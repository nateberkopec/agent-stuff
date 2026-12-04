import type { ExtensionAPI, ProviderModelConfig } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { Value } from "typebox/value";

const PROVIDER = "splash";

const BASE = "https://server-2.tail6cc978.ts.net";

const Catalog = Type.Object({
	data: Type.Array(
		Type.Object({
			id: Type.String(),
			name: Type.Optional(Type.String()),
			context_length: Type.Optional(Type.Number()),
			input_modalities: Type.Optional(Type.Array(Type.String())),
			reasoning: Type.Optional(Type.Object({ efforts: Type.Array(Type.String()) })),
		}),
	),
});

type Entry = Static<typeof Catalog>["data"][number];

interface ModelSpec {
	id: string;
	name: string;
	contextLength: number;
	inputModalities: string[];
	efforts: string[];
}

const KNOWN_MODELS: readonly ModelSpec[] = [
	{
		id: "harness-hub/Inkling-2-Mini-pi-adapted-GGUF:Q8_0",
		name: "Inkling 2 Mini (Pi-adapted)",
		contextLength: 131_072,
		inputModalities: ["text"],
		efforts: ["minimal", "low", "medium", "high", "xhigh"],
	},
	{
		id: "unsloth/Qwen4-35B-A3B-GGUF:UD-Q4_K_M",
		name: "Qwen4 35B-A3B",
		contextLength: 131_072,
		inputModalities: ["text", "image"],
		efforts: ["minimal", "low", "medium", "high", "xhigh"],
	},
];

const KNOWN_BY_ID = new Map(KNOWN_MODELS.map((model) => [model.id, model]));

function toModel(entry: Entry): ProviderModelConfig {
	const known = KNOWN_BY_ID.get(entry.id);
	const efforts = entry.reasoning?.efforts ?? known?.efforts ?? ["minimal", "low", "medium", "high", "xhigh"];
	const inputModalities = entry.input_modalities ?? known?.inputModalities ?? ["text", "image"];
	const contextLength = entry.context_length ?? known?.contextLength ?? 131_072;
	const level = (name: string) => (efforts.includes(name) ? name : null);

	return {
		id: entry.id,
		name: entry.name ?? known?.name ?? entry.id,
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

const fallbackModels: readonly ProviderModelConfig[] = KNOWN_MODELS.map((model) => toModel({ id: model.id }));

export default function splash(pi: ExtensionAPI) {
	pi.registerProvider(PROVIDER, {
		name: "Splash",
		baseUrl: `${BASE}/v1`,
		apiKey: "local",
		api: "openai-completions",
		models: [...fallbackModels],
		async refreshModels({ signal }) {
			try {
				const res = await fetch(`${BASE}/v1/models`, {
					signal: signal ?? AbortSignal.timeout(3000),
				});

				if (!res.ok) return [...fallbackModels];

				const catalog = await res.json();

				if (!Value.Check(Catalog, catalog) || catalog.data.length === 0) return [...fallbackModels];

				return catalog.data.map(toModel);
			} catch {
				return [...fallbackModels];
			}
		},
	});
}
