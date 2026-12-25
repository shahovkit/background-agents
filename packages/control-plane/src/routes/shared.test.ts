import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import type { RequestContext } from "../http/request-context";
import { createLogger } from "../logger";
import { createTestEnv } from "../router.test-support";
import type { TeamAdmissionNeed, TeamAdmissionRequirement } from "../routing/team-admission";
import { requireAll, requireTeam, resolveRepoOrError } from "./shared";

describe("team admission requirements", () => {
  it("excludes presentation capabilities from requireTeam", () => {
    expectTypeOf<Parameters<typeof requireTeam>[0]>().toEqualTypeOf<
      Exclude<TeamAdmissionNeed, "removeMember">
    >();

    // @ts-expect-error Presentation grants are not route authorization needs.
    requireTeam("canReadTeamSessions");
    // @ts-expect-error Presentation grants are not route authorization needs.
    requireTeam("canReadTeamRepositories");
    // @ts-expect-error Presentation grants are not route authorization needs.
    requireTeam("canReadTeamEnvironments");
    // @ts-expect-error Presentation grants are not route authorization needs.
    requireTeam("canReadAutomations");
  });

  it("requires a target path parameter when removing a member", () => {
    const requirement = {
      kind: "team",
      teamIdParam: "id",
      need: "removeMember",
      targetUserIdParam: "userId",
    } as const satisfies TeamAdmissionRequirement;
    expect(requireAll(requirement).allOf).toEqual([requirement]);

    // @ts-expect-error requireTeam cannot express the required target path parameter.
    requireTeam("removeMember");
    // @ts-expect-error Removing a member must name the target path parameter.
    requireAll({ kind: "team", teamIdParam: "id", need: "removeMember" });
  });

  it("keeps read admission quiet and mutation admission audited", () => {
    expect(requireTeam("read").auditAllowed).toBe(false);
    expect(requireTeam("member").auditAllowed).toBe(false);
    expect(requireTeam("canManageMembers").auditAllowed).toBe(true);
    expect(requireTeam("canJoin").auditAllowed).toBe(true);
    expect(requireTeam("canArchive", { auditAllowed: false }).auditAllowed).toBe(false);
  });
});

describe("resolveRepoOrError", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reports an inaccessible repository without naming another provider", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 }))
    );
    const env = createTestEnv({ SCM_PROVIDER: "gitlab", GITLAB_ACCESS_TOKEN: "gl-test-token" });
    const ctx = { request_id: "request-1", trace_id: "trace-1" } as RequestContext;

    await expect(
      resolveRepoOrError(env, "acme", "web", ctx, createLogger("test"))
    ).rejects.toMatchObject({
      status: 404,
      message: "Repository is not accessible for the configured SCM provider",
    });
  });
});
