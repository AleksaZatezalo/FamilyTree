import {
  ApiError,
  apiBase,
  buildUrl,
  describeError,
  fieldErrorsFromApiError,
  request,
} from './client';
import { filenameFromContentDisposition, fetchFamilyExport } from './exports';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

describe('API client', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('calls the same-origin /api by default', async () => {
    fetchMock.mockResolvedValue(json([{ id: 'f1' }]));
    await expect(request('/families')).resolves.toEqual([{ id: 'f1' }]);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/families',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('uses REACT_APP_API_URL as the base when it is set', async () => {
    vi.stubEnv('REACT_APP_API_URL', 'http://localhost:3001/api/');
    expect(apiBase()).toBe('http://localhost:3001/api');
    fetchMock.mockResolvedValue(json({}));
    await request('/families/abc');
    expect(fetchMock.mock.calls[0]![0]).toBe('http://localhost:3001/api/families/abc');
  });

  it('sends JSON bodies with the right headers', async () => {
    fetchMock.mockResolvedValue(json({ id: 'm1' }, { status: 201 }));
    await request('/families/f1/members', { method: 'POST', body: { firstName: 'Ann' } });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe('{"firstName":"Ann"}');
    expect(init?.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  it('builds query strings, skipping empty values and joining lists', () => {
    expect(
      buildUrl('/x', { q: 'anna maria', generation: [1, 2], gender: undefined, empty: '' }),
    ).toBe('/api/x?q=anna+maria&generation=1%2C2');
    expect(buildUrl('/x')).toBe('/api/x');
  });

  it('resolves with undefined for 204 answers', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(request<void>('/families/f1', { method: 'DELETE' })).resolves.toBeUndefined();
  });

  it('maps error bodies to ApiError', async () => {
    fetchMock.mockResolvedValue(
      json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'The request is invalid',
            details: [{ path: 'foundingMember.firstName', message: 'First name is required' }],
          },
        },
        { status: 400 },
      ),
    );
    const error = await request('/families', { method: 'POST', body: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'The request is invalid',
      details: [{ path: 'foundingMember.firstName', message: 'First name is required' }],
    });
  });

  it('keeps the message of a 409 conflict', async () => {
    fetchMock.mockResolvedValue(
      json(
        { error: { code: 'CONFLICT', message: 'A child can have at most 2 biological parents' } },
        { status: 409 },
      ),
    );
    await expect(request('/x', { method: 'POST', body: {} })).rejects.toMatchObject({
      status: 409,
      message: 'A child can have at most 2 biological parents',
    });
  });

  it('turns unreadable error answers into a generic ApiError', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(request('/x')).rejects.toMatchObject({
      status: 502,
      code: 'HTTP_ERROR',
      message: expect.stringContaining('server'),
    });
  });

  it('reports network failures', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(request('/x')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('rejects answers that are not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('nope', { status: 200 }));
    await expect(request('/x')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('maps detail paths to form fields', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'invalid', [
      { path: 'foundingMember.firstName', message: 'First name is required' },
      { path: 'name', message: 'Family name is required' },
      { path: '', message: 'Something general' },
    ]);
    expect(fieldErrorsFromApiError(error, 'foundingMember.')).toEqual({
      fields: { firstName: 'First name is required' },
      unmapped: ['Family name is required', 'Something general'],
    });
    expect(fieldErrorsFromApiError(error)).toMatchObject({
      fields: { foundingMember: 'First name is required', name: 'Family name is required' },
    });
    expect(fieldErrorsFromApiError(new Error('x'))).toEqual({ fields: {}, unmapped: [] });
  });

  it('describes an error with the problems the API reported', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'The request is invalid', [
      { path: 'foundingMember.firstName', message: 'First name is required' },
      { path: 'name', message: 'Family name is required' },
    ]);
    expect(describeError(error)).toEqual({
      message: 'The request is invalid',
      details: ['First name is required', 'Family name is required'],
    });
    expect(describeError(new Error('boom'))).toEqual({ message: 'boom', details: [] });
    expect(describeError('weird').message).toMatch(/something went wrong/i);
  });
});

describe('exports', () => {
  it('reads the file name from Content-Disposition', () => {
    expect(filenameFromContentDisposition('attachment; filename="baker-family.json"', 'x')).toBe(
      'baker-family.json',
    );
    expect(
      filenameFromContentDisposition("attachment; filename*=UTF-8''Petrovi%C4%87.ged", 'x'),
    ).toBe('Petrović.ged');
    expect(filenameFromContentDisposition('attachment; filename=plain.ged', 'x')).toBe('plain.ged');
    expect(
      filenameFromContentDisposition(
        'attachment; filename="a.json"; filename*=UTF-8\'\'b.json',
        'x',
      ),
    ).toBe('b.json');
    expect(filenameFromContentDisposition(null, 'fallback.json')).toBe('fallback.json');
  });

  it('downloads the export as a blob with the server file name', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('0 HEAD', {
        headers: { 'Content-Disposition': 'attachment; filename="bakers.ged"' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const file = await fetchFamilyExport('f1', 'gedcom');
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/families/f1/export?format=gedcom');
    expect(file.filename).toBe('bakers.ged');
    expect(await file.blob.text()).toBe('0 HEAD');
    vi.unstubAllGlobals();
  });
});
