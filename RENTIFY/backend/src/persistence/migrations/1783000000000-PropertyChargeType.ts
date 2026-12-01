import { MigrationInterface, QueryRunner } from 'typeorm';

export class PropertyChargeType1783000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE propiedades ADD COLUMN tipo_cobro text NOT NULL DEFAULT 'POR_NOCHE',
      ADD CONSTRAINT propiedad_tipo_cobro_valido CHECK (tipo_cobro IN ('POR_NOCHE', 'POR_PERSONA'))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE propiedades DROP CONSTRAINT propiedad_tipo_cobro_valido, DROP COLUMN tipo_cobro');
  }
}
