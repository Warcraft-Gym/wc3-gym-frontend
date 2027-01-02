/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";
import { getW3CMMR } from "@/helpers/w3c-stats";

export type Row = Record<string, any>;

/** The MMR of one race: the entry's MMR; list payloads carry live entries only. */
export const mmrOf = (player: Row | undefined | null, race?: string | null) => getW3CMMR(player as Row, race as string);

