import type { ExtensionAPI, ProviderModelConfig } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { Value } from "typebox/value";

const PROVIDER = "splash";

const BASE = "https://server-2.tail6cc978.ts.net";

const DEFAULT_CONTEXT_LENGTH = 131_072;

const DEFAULT_EFFORTS = ["minimal", "low", "medium", "high", "xhigh"];

const Reasoning = Type.Object({
	efforts: Type.Array(Type.String()),
});

const Metadata = Type.Object({
	context_length: Type.Optional(Type.Number()),
	input_modalities: Type.Optional(Type.Array(Type.String())),
	reasoning: Type.Optional(Reasoning),
});

const Catalog = Type.Object({
	data: Type.Array(
		Type.Object({
			id: Type.String(),
			name: Type.Optional(Type.String()),
			context_length: Type.Optional(Type.Number()),
			input_modalities: Type.Optional(Type.Array(Type.String())),
			architecture: Type.Optional(
				Type.Object({
					input_modalities: Type.Optional(Type.Array(Type.String())),
				}),
			),
			reasoning: Type.Optional(Reasoning),
			meta: Type.Optional(
				Type.Object({
					llamaswap: Type.Optional(Metadata),
				}),
			),
		}),
	),
});

type Entry = Static<typeof Catalog>["data"][number];

function toModel(entry: Entry): ProviderModelConfig {
	const meta = entry.meta?.llamaswap;
	const efforts = entry.reasoning?.efforts ?? meta?.reasoning?.efforts ?? DEFAULT_EFFORTS;

	const inputModalities = entry.input_modalities ??
		entry.architecture?.input_modalities ??
		meta?.input_modalities ?? ["text"];

	const contextLength = entry.context_length ?? meta?.context_length ?? DEFAULT_CONTEXT_LENGTH;
	const level = (name: string) => (efforts.includes(name) ? name : null);

	return {
		id: entry.id,
		name: entry.name ?? entry.id,
		reasoning: true,
		thinkingLevelMap: {
			off: "none",
			minimal: level("minimal"),
			low: level("low"),
			medium: level("medium"),
			high: level("high"),
			xhigh: level("xhigh"),
		},
		input: inputModalities.includes("image") ? ["text", "image"] : ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: contextLength,
		maxTokens: Math.min(32_000, Math.floor(contextLength / 4)),
		compat: {
			supportsStore: false,
			supportsDeveloperRole: false,
			supportsReasoningEffort: true,
			supportsUsageInStreaming: true,
			supportsStrictMode: false,
			supportsMidConvoSystemMessages: true,
			maxTokensField: "max_tokens",
			thinkingFormat: "openai",
		},
	};
}

async function fetchModels(signal?: AbortSignal): Promise<ProviderModelConfig[]> {
	try {
		const res = await fetch(`${BASE}/v1/models`, {
			signal: signal ?? AbortSignal.timeout(3000),
		});

		if (!res.ok) return [];

		const catalog = await res.json();

		if (!Value.Check(Catalog, catalog)) return [];

		return catalog.data.map(toModel);
	} catch {
		return [];
	}
}

export default async function splash(pi: ExtensionAPI) {
	const models = await fetchModels();

	pi.registerProvider(PROVIDER, {
		name: "Splash",
		baseUrl: `${BASE}/v1`,
		apiKey: "local",
		api: "openai-completions",
		models,
		refreshModels: ({ signal }) => fetchModels(signal),
	});
}
