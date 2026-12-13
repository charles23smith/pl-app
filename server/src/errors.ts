// An error we expect and whose message is safe to show the client,
// e.g. throw new HttpError(404, "Set not found").
// Anything that is NOT an HttpError is treated as a bug and becomes a generic 500.
export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}
