export interface Profile {
	name: string;
	providers: readonly string[] | "all";
	status?: string;
}

const allowlist: Profile = {
	name: "allowlist",
	providers: ["openai", "claude-code", "google-vertex", "baseten", "splash"],
};

const splashHosts = new Set(["127.0.0.1", "localhost", "[::1]", "server-2.tail6cc978.ts.net"]);

export function endpointAllowed(provider: string, baseUrl: string): boolean {
	if (provider !== "splash") return true;

	return splashHosts.has(new URL(baseUrl).hostname);
}

const profiles = new Map<string, Profile>([
	[allowlist.name, allowlist],
	["unrestricted", { name: "unrestricted", providers: "all", status: "[WARNING: UNRESTRICTED]" }],
]);

export function resolveProfile(mode: string | undefined): Profile {
	if (!mode) return allowlist;

	return (
		profiles.get(mode) ?? {
			...allowlist,
			status: `[WARNING: UNKNOWN DATASAFE MODE ${mode}, USING ALLOWLIST]`,
		}
	);
}
