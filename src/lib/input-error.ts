/** A problem the person can fix, in words they can read. `field` is the input it belongs to, or "form". */
export class InputError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = "InputError";
  }
}
