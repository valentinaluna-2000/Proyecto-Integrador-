import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { types } from 'pg';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { rootCertificates } from 'tls';
import { env, required } from '../common/config';
import * as entities from './entities';
import { Initial1780000000000 } from './migrations/1780000000000-Initial';
import { PropertyListingImageIndex1780000000001 } from './migrations/1780000000001-PropertyListingImageIndex';
import { BlockReservationOverlap1781000000000 } from './migrations/1781000000000-BlockReservationOverlap';
import { CheckoutBeforeCheckin1782000000000 } from './migrations/1782000000000-CheckoutBeforeCheckin';
import { PropertyChargeType1783000000000 } from './migrations/1783000000000-PropertyChargeType';
import { ReservationChargeType1784000000000 } from './migrations/1784000000000-ReservationChargeType';
import { CancellationLate1785000000000 } from './migrations/1785000000000-CancellationLate';
types.setTypeParser(1082, (value) => value);
export function makeDataSource(url = required('DATABASE_URL')) {
  const parsed = new URL(url);
  // pg connection-string SSL parameters override driver TLS options. Use our explicit policy.
  for (const key of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert'])
    parsed.searchParams.delete(key);
  return new DataSource({
    type: 'postgres',
    url: parsed.toString(),
    ssl:
      env('DATABASE_SSL', 'true') === 'true'
        ? {
            rejectUnauthorized: true,
            ca: [
              ...rootCertificates,
              readFileSync(
                resolve(__dirname, '../../', env('DATABASE_SSL_CA_FILE', 'certs/supabase-ca.crt')),
                'utf8',
              ),
            ],
          }
        : false,
    entities: Object.values(entities),
    migrations: [Initial1780000000000, PropertyListingImageIndex1780000000001, BlockReservationOverlap1781000000000, CheckoutBeforeCheckin1782000000000, PropertyChargeType1783000000000, ReservationChargeType1784000000000, CancellationLate1785000000000],
    synchronize: false,
    logging: false,
    extra: { max: 10, connectionTimeoutMillis: 10000 },
  });
}
export default makeDataSource();
