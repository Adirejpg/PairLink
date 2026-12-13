// POST /api/move  { date, chain: string[], word }  ->  MoveResult (+ par and solution once solved)
import { NextResponse } from "next/server";
import { validateMove } from "@/src/lib/game";
import { loadGraph, puzzleForDate } from "@/src/lib/load";
import { gameDate } from "@/src/lib/dates";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { date?: string; chain?: unknown; word?: unknown } | null;
  const date = body?.date ?? "";
  const puzzle = puzzleForDate(date);
  // Only today's puzzle (or an earlier one) can be played; future puzzles stay hidden.
  if (!puzzle || date > gameDate()) return NextResponse.json({ ok: false, error: "bad_chain" }, { status: 404 });
  const chain = Array.isArray(body?.chain) ? body!.chain.filter((w): w is string => typeof w === "string") : [];
  if (chain[0] !== puzzle.start || typeof body?.word !== "string" || body.word.length > 40 || chain.length > 200) {
    return NextResponse.json({ ok: false, error: "bad_chain" }, { status: 400 });
  }
  const result = validateMove(loadGraph(), chain, body.word, puzzle.target);
  if (result.ok && result.solved) {
    return NextResponse.json({ ...result, par: puzzle.par, solution: puzzle.solution });
  }
  return NextResponse.json(result);
}
