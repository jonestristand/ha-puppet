export class CannotOpenPageError extends Error {
  status: number;
  pagePath: string;

  constructor(status: number, pagePath: string) {
    super(`Unable to open page: ${pagePath} (${status})`);
    this.status = status;
    this.pagePath = pagePath;
    this.name = 'CannotOpenPageError';
  }
}
