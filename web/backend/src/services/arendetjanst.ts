import { NYCKEL_WEBB, RTJ_MANAGEMENT_BASE_URL } from '@config';
import ExternalApiService from '@services/external-api.service';

/** Anslutningen till ärendetjänsten (rtj-management), med webbens nyckel. */
export const arendetjanst = (): ExternalApiService => new ExternalApiService(RTJ_MANAGEMENT_BASE_URL || '', NYCKEL_WEBB);
