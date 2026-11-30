import { AiFailure, identifyExercise } from "@/server/ai";
import { jsonError, parseJsonBody } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";
import { exerciseIdentifyRequestSchema, type ExerciseIdentification } from "@/lib/schemas";

export const maxDuration = 60;

export async function POST(request: Request): Promise<Response> {
  const limited = rateLimit("exercise", request);
  if (limited) return limited;

  const parsed = await parseJsonBody(request, exerciseIdentifyRequestSchema);
  if (!parsed.ok) return parsed.response;

  try {
    const result: ExerciseIdentification = await identifyExercise(parsed.data);
    return Response.json(result);
  } catch (error) {
    if (error instanceof AiFailure) {
      console.error("[exercise-identify]", error.message, error.cause);
      return error.kind === "bad_output"
        ? jsonError(502, "AI_BAD_OUTPUT", "We couldn't tell which exercise this is.")
        : jsonError(503, "AI_UNAVAILABLE", "Exercise detection is unavailable right now.");
    }
    console.error("[exercise-identify] unexpected", error);
    return jsonError(500, "INTERNAL_ERROR", "Something went wrong on our side. Try again.");
  }
}
