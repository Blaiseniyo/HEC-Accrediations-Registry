/** Expected refusals come back as data, so a form can show them next to the right field (AGENTS.md). */
export type ActionResult<T = object, F extends string = string> =
  ({ ok: true } & T) | { ok: false; field?: F; message: string }

export const refuse = <F extends string>(message: string, field?: F) => ({ ok: false, message, field }) as const
