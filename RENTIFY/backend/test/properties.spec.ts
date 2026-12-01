import { PropertiesService } from '../src/properties/properties.service';
import { ImagenPropiedad, Propiedad } from '../src/persistence/entities';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PropertyDto, UpdatePropertyDto } from '../src/common/dtos';
import { validationMessages } from '../src/common/validation';

describe.each([PropertyDto, UpdatePropertyDto])('Descripción de propiedad en %s', (Dto) => {
  const errorsFor = (descripcion: unknown) =>
    validateSync(plainToInstance(Dto, { descripcion })).filter((error) => error.property === 'descripcion');
  test.each([
    ['', false],
    ['a'.repeat(19), false],
    ['a'.repeat(20), true],
    ['Una casa cómoda con patio y cocina equipada.', true],
    ['a'.repeat(1000), true],
    ['a'.repeat(1001), false],
    ['¡Cómodo! Nº 42, jardín, Wi-Fi y café ☕.', true],
    [' '.repeat(25), false],
  ])('valida límite y contenido %#', (value, valid) => {
    expect(errorsFor(value).length === 0).toBe(valid);
  });
  test('informa límites claramente y exige texto', () => {
    expect(validationMessages(errorsFor('corta'))).toContain('La descripción debe tener al menos 20 caracteres.');
    expect(validationMessages(errorsFor('a'.repeat(1001)))).toContain('La descripción no puede superar los 1000 caracteres.');
    expect(errorsFor(123).length).toBeGreaterThan(0);
  });
});

describe('Listado de propiedades', () => {
  test('resuelve la portada en la consulta principal y no ejecuta una consulta por propiedad', async () => {
    const query = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      leftJoinAndMapMany: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[{ id: 1, imagenes: [{ url: 'cover.jpg' }] }], 1]),
    };
    const imageRepository = { find: jest.fn() };
    const db = {
      getRepository: (entity: unknown) =>
        entity === Propiedad ? { createQueryBuilder: () => query } : imageRepository,
    };
    const service = new PropertiesService(db as any, {} as any);

    await expect(service.list({ page: 1, limit: 12 })).resolves.toEqual({
      items: [{ id: 1, imagenes: [{ url: 'cover.jpg' }] }],
      total: 1,
      page: 1,
      limit: 12,
    });
    expect(query.leftJoinAndMapMany).toHaveBeenCalledWith(
      'p.imagenes',
      ImagenPropiedad,
      'image',
      expect.stringContaining('ORDER BY i.orden ASC'),
    );
    expect(imageRepository.find).not.toHaveBeenCalled();
  });
});
