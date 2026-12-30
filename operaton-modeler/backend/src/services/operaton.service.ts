import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import FormData from 'form-data';
import { API_BASE_URL, MUNICIPALITY_ID, NYCKEL_MODELLERARE } from '@config';
import { HttpException } from '@exceptions/HttpException';

/**
 * HTTP client to api-service-operaton scoped to the configured municipality.
 * Every call carries the modeler's own service key, which the engine must have been
 * given too (NYCKEL_MODELLERARE in both).
 */
class OperatonService {
  private base = `${API_BASE_URL}/${MUNICIPALITY_ID}`;

  async get<T>(path: string, config: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ ...config, method: 'GET', url: this.base + path });
  }

  async post<T>(path: string, body?: unknown, config: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ ...config, method: 'POST', url: this.base + path, data: body });
  }

  async delete<T>(path: string, config: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.request<T>({ ...config, method: 'DELETE', url: this.base + path });
  }

  /**
   * Forward a multipart upload (deployments). Caller passes the file buffer
   * + filename + content type so this service stays generic.
   */
  async postMultipart<T>(
    path: string,
    file: { buffer: Buffer; filename: string; contentType: string },
    fields: Record<string, string> = {},
  ): Promise<AxiosResponse<T>> {
    const form = new FormData();
    form.append('file', file.buffer, { filename: file.filename, contentType: file.contentType });
    for (const [key, value] of Object.entries(fields)) form.append(key, value);

    return this.request<T>({
      method: 'POST',
      url: this.base + path,
      data: form,
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });
  }

  private async request<T>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    try {
      return await axios.request<T>({
        timeout: 30_000,
        ...config,
        headers: { ...(config.headers || {}), Authorization: `Bearer ${NYCKEL_MODELLERARE}` },
      });
    } catch (err: any) {
      const status = err?.response?.status;
      // The engine refused our own key. To the browser a 401 would say that the user is logged out.
      if (status === 401) throw new HttpException(502, 'Operaton call failed', 'NYCKEL_MODELLERARE was refused');
      const message = err?.response?.data?.detail || err?.response?.data?.title || err?.message || 'Operaton call failed';
      throw new HttpException(status || 502, 'Operaton call failed', message);
    }
  }
}

export const operatonService = new OperatonService();
