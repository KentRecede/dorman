/** An error that carries an HTTP status, so route code can just `throw` it. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
