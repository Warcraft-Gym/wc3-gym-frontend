export { cn } from "cn"

// Rows that read again stay drawn: under aria-busy they dim after 0.3 s, so a fast answer never flickers
export const BUSY = "transition-opacity duration-150 motion-reduce:duration-0 aria-busy:opacity-60 aria-busy:delay-300"
