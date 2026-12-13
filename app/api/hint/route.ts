// POST /api/hint  { date, chain: string[] }  ->  { letter: string | null }
import { NextResponse } from "next/server";
import { nextWordHint } from "@/src/lib/game";
import { loadGraph, puzzleForDate } from "@/src/lib/load";
import { gameDate } from "@/src/lib/dates";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { date?: string; chain?: unknown } | null;
  const date = body?.date ?? "";
  const puzzle = puzzleForDate(date);
  if (!puzzle || date > gameDate()) return NextResponse.json({ letter: null }, { status: 404 });
  const chain = Array.isArray(body?.chain) ? body!.chain.filter((w): w is string => typeof w === "string") : [];
  if (chain[0] !== puzzle.start) return NextResponse.json({ letter: null }, { status: 400 });
  const word = nextWordHint(loadGraph(), chain, puzzle.target);
  return NextResponse.json({ letter: word ? word[0] : null });
}
