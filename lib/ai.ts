import OpenAI from "openai";

export function ai(): OpenAI {
  if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured.");
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

export async function embed(texts: string[]): Promise<number[][]> {
  const result = await ai().embeddings.create({ model: "text-embedding-3-small", input: texts });
  return result.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
}

export function vector(values: number[]): string {
  if (values.length !== 1536 || values.some((value) => !Number.isFinite(value))) {
    throw new Error("Invalid embedding returned by the AI provider.");
  }
  return `[${values.join(",")}]`;
}
