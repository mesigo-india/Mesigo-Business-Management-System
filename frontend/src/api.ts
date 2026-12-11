export type ApiFailure = { code: string; messageGu: string; messageEn: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly info: ApiFailure,
  ) {
    super(info.messageEn);
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const response = await fetch(path, { credentials: 'include', ...init, headers });
  const text = await response.text();
  const data = text ? (JSON.parse(text) as { error?: ApiFailure }) : null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error ?? { code: 'INTERNAL', messageGu: 'આ કામ અટક્યું.', messageEn: 'This action stopped.' },
    );
  }
  return data as T;
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  language: 'gu' | 'en';
  theme: 'light' | 'dark';
  permissions: string[];
};
