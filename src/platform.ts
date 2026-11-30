import api, { route, getAppContext } from "@forge/api";
import { Parser } from "htmlparser2";
import { z } from "zod";
import {
  id,
  type Capture,
  type Change,
  type Concept,
  type Config,
  type RecordData,
  type Revision,
} from "./model";

type Path = Parameters<ReturnType<typeof api.asUser>["requestJira"]>[0];
export class SourceError extends Error {
  constructor(
    public status: number,
    service: string,
  ) {
    super(
      service +
        " returned " +
        status +
        ". Check product connection, current access, or retry later.",
    );
  }
}
async function read(
  path: Path,
  product: "jira" | "wiki" = "jira",
  body?: object,
) {
  const user = api.asUser();
  const response =
    product === "wiki"
      ? await user.requestConfluence(path)
      : await user.requestJira(
          path,
          body
            ? {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
              }
            : undefined,
        );
  if (!response.ok)
    throw new SourceError(
      response.status,
      product === "wiki" ? "Confluence" : "Jira",
    );
  return response.json() as Promise<unknown>;
}
const str = z.string(),
  ref = z.union([z.number(), str]).transform(String);
const actor = z.object({ accountId: str.optional() }).nullish();
const option = z.object({ id: ref, name: str });
const desk = z.object({ id: ref, projectId: ref, projectName: str });
const list = <T extends z.ZodType>(schema: T) =>
  z.object({ values: z.array(schema), isLastPage: z.boolean() });
const jira = async <T extends z.ZodType>(
  schema: T,
  path: Path,
  body?: object,
) => schema.parse(await read(path, "jira", body));
const wiki = async <T extends z.ZodType>(schema: T, path: Path) =>
  schema.parse(await read(path, "wiki"));
export async function authorize(
  project: string,
  agent = false,
  issue?: string,
) {
  id.parse(project);
  const permissions = agent
    ? "BROWSE_PROJECTS,SERVICEDESK_AGENT"
    : "BROWSE_PROJECTS,ADMINISTER_PROJECTS";
  const params = issue
    ? new URLSearchParams({ issueId: issue, permissions })
    : new URLSearchParams({ projectId: project, permissions });
  const data = await jira(
    z.object({
      permissions: z.record(str, z.object({ havePermission: z.boolean() })),
    }),
    route`/rest/api/3/mypermissions?${params}`,
  );
  if (!permissions.split(",").every((k) => data.permissions[k]?.havePermission))
    throw Error(
      agent
        ? "A service agent with issue access is required."
        : "A project administrator with browse access is required.",
    );
}
export async function discoverDesk(project: string) {
  for (let start = 0; start < 400; start += 50) {
    const page = await jira(
      list(desk),
      route`/rest/servicedeskapi/servicedesk?start=${start}&limit=50`,
    );
    const result = page.values.find((d) => d.projectId === project);
    if (result) return result;
    if (page.isLastPage) break;
  }
  throw Error(
    "Open Roundtrip from a visible Jira Service Management project. Service desk discovery covers 400 entries.",
  );
}
export async function catalog(deskId: string) {
  const types = [];
  for (let start = 0; start < 200; start += 50) {
    const page = await jira(
      list(option),
      route`/rest/servicedeskapi/servicedesk/${deskId}/requesttype?start=${start}&limit=50`,
    );
    types.push(...page.values);
    if (page.isLastPage) break;
    if (start === 150)
      throw Error("Request type catalog exceeds the 200-type setup limit.");
  }
  const fields = await jira(
    z.array(option.extend({ schema: z.object({ type: str }).optional() })),
    route`/rest/api/3/field`,
  );
  return {
    types,
    fields: fields
      .filter(
        (f) => /^customfield_\d+$/.test(f.id) && f.schema?.type === "string",
      )
      .map(({ id, name }) => ({ id, name })),
  };
}
export async function portalAccess(d: string, t: string) {
  const result = await jira(
    option.extend({ serviceDeskId: ref }),
    route`/rest/servicedeskapi/servicedesk/${id.parse(d)}/requesttype/${id.parse(t)}`,
  );
  if (result.id !== t || result.serviceDeskId !== d)
    throw Error("Request type unavailable.");
}
export async function seedRequest(
  d: string,
  type: string,
  summary: string,
  description: string,
) {
  return jira(
    z.object({ issueId: ref, issueKey: str }),
    route`/rest/servicedeskapi/request`,
    {
      serviceDeskId: d,
      requestTypeId: type,
      requestFieldValues: { summary, description },
    },
  );
}
export async function seedComment(issue: string, body: string) {
  return jira(
    z.object({ id: ref }),
    route`/rest/servicedeskapi/request/${issue}/comment`,
    { body, public: true },
  );
}
export function passageText(html: string) {
  const blocks: string[] = [];
  let buf = "";
  let skipped = 0;
  const block = (tag: string) =>
    ["p", "li", "h1", "h2", "h3", "td", "br", "div"].includes(tag);
  const flush = () => {
    if (buf.trim()) blocks.push(buf.replace(/\s+/g, " ").trim());
    buf = "";
  };
  const parser = new Parser(
    {
      onopentag(name) {
        if (
          skipped ||
          name.startsWith("ac:") ||
          name.startsWith("ri:") ||
          name === "script" ||
          name === "style"
        )
          skipped++;
        else if (block(name)) flush();
      },
      onclosetag(name) {
        if (skipped) skipped--;
        else if (block(name)) flush();
      },
      ontext(s) {
        if (!skipped) buf += s;
      },
    },
    { decodeEntities: true },
  );
  parser.end(html);
  flush();
  return blocks.join("\n");
}
const doc = z.object({
  id: ref,
  title: str,
  status: str,
  version: z.object({ number: z.number(), createdAt: str }),
  body: z.object({ storage: z.object({ value: str.max(300000) }) }),
});
export async function policy(
  page: string,
  version?: number,
): Promise<Revision> {
  id.parse(page);
  const p = await wiki(
    doc,
    version
      ? route`/wiki/api/v2/pages/${page}?body-format=storage&version=${version}`
      : route`/wiki/api/v2/pages/${page}?body-format=storage`,
  );
  if (
    p.id !== page ||
    (version && p.version.number !== version) ||
    (!version && p.status !== "current")
  )
    throw Error("Policy revision is unavailable.");
  return {
    page,
    version: p.version.number,
    at: p.version.createdAt,
    title: p.title,
    text: passageText(p.body.storage.value),
  };
}
export async function findPages(title: string) {
  const p = await wiki(
    z.object({
      results: z.array(option.omit({ name: true }).extend({ title: str })),
    }),
    route`/wiki/api/v2/pages?title=${title}&status=current&limit=25`,
  );
  return p.results.map((r) => ({ id: r.id, name: r.title }));
}
export async function sources(concepts: Concept[], from?: number) {
  const result: Record<string, Revision[]> = {};
  for (const page of new Set(concepts.map((c) => c.page))) {
    const latest = await policy(page);
    const revisions = [latest];
    if (from)
      for (
        let v = latest.version - 1;
        v > 0 &&
        revisions.length < 4 &&
        Date.parse(revisions.at(-1)!.at) > from;
        v--
      ) {
        try {
          revisions.push(await policy(page, v));
        } catch (e) {
          if (e instanceof SourceError && e.status === 404) break;
          throw e;
        }
      }
    result[page] = revisions;
  }
  return result;
}
const request = z.object({
  issueId: ref,
  issueKey: str,
  requestTypeId: ref,
  serviceDeskId: ref,
  createdDate: z.object({ jira: str }),
  reporter: actor,
});
const issueSchema = z.object({
  id: ref,
  key: str,
  fields: z
    .object({ project: z.object({ id: ref }), created: str, updated: str })
    .catchall(z.unknown()),
});
const jsmComment = z.object({
  id: ref,
  public: z.boolean(),
  body: str,
  author: actor,
  created: z.object({ jira: str }),
});
const jiraComment = z.object({
  id: ref,
  created: str,
  updated: str,
  author: actor,
  body: str,
});
const history = z.object({
  id: ref,
  created: str,
  items: z.array(
    z.object({
      field: str,
      fieldId: str.optional(),
      fromString: str.nullable().optional(),
      toString: str.nullable().optional(),
    }),
  ),
});
const captureSchema = z.object({
  version: z.number().int().positive(),
  type: id,
  shown: z.boolean(),
  answer: str.max(400),
});
export function decodeProperty(value: unknown): Capture | null {
  const field = z.object({ key: str, value: z.unknown() });
  const wrapped = z.object({ fields: z.array(field) }).safeParse(value);
  const raw = wrapped.success
    ? wrapped.data.fields.find((x) => x.key === "roundtrip")?.value
    : z.object({ roundtrip: z.unknown() }).safeParse(value).data?.roundtrip;
  const parsed = captureSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
async function capture(issue: string) {
  try {
    const prop = await jira(
      z.object({ value: z.unknown() }),
      route`/rest/api/3/issue/${issue}/properties/${getAppContext().appAri.appId}`,
    );
    return decodeProperty(prop.value);
  } catch (e) {
    if (e instanceof SourceError && e.status === 404) return null;
    throw e;
  }
}
export async function issueSource(
  issueId: string,
  project: string,
  deskId: string,
  config: Config,
): Promise<RecordData | null> {
  const fieldIds = config.concepts.map((c) => c.field).filter(Boolean);
  const fields = ["project", "created", "updated", ...fieldIds].join(",");
  const issue = await jira(
    issueSchema,
    route`/rest/api/3/issue/${issueId}?fields=${fields}`,
  );
  if (issue.fields.project.id !== project)
    throw Error("Issue is outside this project.");
  let req;
  try {
    req = await jira(request, route`/rest/servicedeskapi/request/${issueId}`);
  } catch (e) {
    if (e instanceof SourceError && e.status === 404) return null;
    throw e;
  }
  if (
    req.serviceDeskId !== deskId ||
    req.issueId !== issue.id ||
    !config.concepts.some((c) => c.types.includes(req.requestTypeId))
  )
    return null;
  const [jsm, jc, h, property, channel] = await Promise.all([
    jira(
      list(jsmComment),
      route`/rest/servicedeskapi/request/${issueId}/comment?limit=50`,
    ),
    jira(
      z.object({ comments: z.array(jiraComment), total: z.number() }),
      route`/rest/api/2/issue/${issueId}/comment?maxResults=50`,
    ),
    jira(
      z.object({ values: z.array(history), isLast: z.boolean() }),
      route`/rest/api/3/issue/${issueId}/changelog?maxResults=100`,
    ),
    capture(issueId),
    readChannel(issueId),
  ]);
  const changes: Change[] = h.values.flatMap((v) =>
    v.items
      .filter(
        (i) =>
          fieldIds.includes(i.fieldId ?? "") &&
          i.fromString !== undefined &&
          i.toString !== undefined,
      )
      .map((i) => ({
        id: v.id,
        at: v.created,
        field: i.fieldId!,
        before: i.fromString!,
        after: i.toString!,
      })),
  );
  const comments = jsm.values.map((c) => {
    const pair = jc.comments.find(
      (v) =>
        v.id === c.id &&
        v.author?.accountId === c.author?.accountId &&
        Date.parse(v.created) === Date.parse(c.created.jira),
    );
    return {
      id: c.id,
      at: c.created.jira,
      updated: pair?.updated ?? "",
      public: c.public,
      actor: c.author?.accountId ?? "",
      body: c.public ? c.body.slice(0, 1600) : "",
    };
  });
  const coverage =
    jsm.isLastPage &&
    h.isLast &&
    jc.total === jc.comments.length &&
    jsm.values.every((c) => !c.public || c.body.length <= 1600) &&
    comments.every((c) => !!c.updated) &&
    !h.values.some((v) =>
      v.items.some(
        (i) =>
          fieldIds.includes(i.fieldId ?? "") &&
          (i.fromString === undefined || i.toString === undefined),
      ),
    );
  return {
    id: issue.id,
    key: issue.key,
    type: req.requestTypeId,
    created: req.createdDate.jira,
    updated: issue.fields.updated,
    reporter: req.reporter?.accountId ?? "",
    comments,
    changes,
    complete: coverage,
    typeChanged: h.values.some((v) =>
      v.items.some((i) => /request type/i.test(i.field)),
    ),
    capture: property,
    channel,
  };
}
async function readChannel(issueId: string) {
  try {
    const result = await jira(
      z.object({ value: z.object({ value: str }) }),
      route`/rest/api/3/issue/${issueId}/properties/request.channel.type`,
    );
    return result.value.value;
  } catch (e) {
    if (e instanceof SourceError && e.status === 404) return "unknown";
    throw e;
  }
}
export async function agentContext(
  issueId: string,
  project: string,
  active: import("./model").LiveRule | null,
) {
  const fields = active?.field ? "project," + active.field : "project";
  const q = await jira(
    z.object({ fields: z.record(str, z.unknown()) }),
    route`/rest/api/3/issue/${issueId}?fields=${fields}`,
  );
  if (z.object({ id: ref }).parse(q.fields.project).id !== project)
    throw Error("Issue access changed.");
  const req = await jira(
    request,
    route`/rest/servicedeskapi/request/${issueId}`,
  );
  const result = await capture(issueId);
  const value =
    active?.field && typeof q.fields[active.field] === "string"
      ? String(q.fields[active.field]).slice(0, 400)
      : "";
  return { result, type: req.requestTypeId, desk: req.serviceDeskId, value };
}
export async function searchIssues(
  project: string,
  days: number,
  anchor: string,
  cursor: string,
) {
  // UTC cutoffs are applied exactly to each record below. JQL uses a slightly wider
  // relative interval to avoid relying on the querying user's Jira timezone.
  const jql =
    "project = " +
    id.parse(project) +
    " AND created >= -" +
    (days + 1) +
    "d ORDER BY created DESC, key DESC";
  return jira(
    z.object({
      issues: z.array(z.object({ id: ref })),
      nextPageToken: str.optional(),
    }),
    route`/rest/api/3/search/jql`,
    {
      jql,
      fields: ["id"],
      maxResults: 4,
      ...(cursor ? { nextPageToken: cursor } : {}),
    },
  );
}
