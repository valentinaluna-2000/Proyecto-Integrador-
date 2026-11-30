import { PropertiesService } from '../src/properties/properties.service';
import { ImagenPropiedad, Propiedad } from '../src/persistence/entities';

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
