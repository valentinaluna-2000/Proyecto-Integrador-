import { MigrationInterface, QueryRunner } from 'typeorm';

export class CancellationLate1785000000000 implements MigrationInterface {
  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE cancelaciones ADD COLUMN es_tardia boolean');
  }
  async down(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE cancelaciones DROP COLUMN es_tardia');
  }
}
