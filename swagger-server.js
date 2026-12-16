const express = require('express');
const swaggerUi = require('swagger-ui-express');
const os = require('os');

const app = express();
const PORT = 8000;

const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'API de Inventario y Sitios',
    version: '1.0.0',
    description:
      'Documentación Swagger de los endpoints de autenticación, inventario de productos y registro de sitios geolocalizados con Supabase.',
  },
  servers: [
    {
      url: 'http://localhost:8000/api',
      description: 'Servidor local',
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      Sitio: {
        type: 'object',
        required: ['usuario', 'nombre', 'latitud', 'longitud'],
        properties: {
          id: { type: 'integer', example: 1 },
          usuario: { type: 'string', example: 'admin' },
          nombre: { type: 'string', example: 'Centro Histórico' },
          descripcion: { type: 'string', example: 'Referencia del lugar' },
          latitud: { type: 'string', example: '-0.180653' },
          longitud: { type: 'string', example: '-78.467834' },
          foto_url: { type: 'string', nullable: true, example: 'data:image/jpeg;base64,...' },
        },
      },
      Producto: {
        type: 'object',
        required: ['nombre', 'precio'],
        properties: {
          id: { type: 'integer', example: 10 },
          nombre: { type: 'string', example: 'Laptop HP' },
          categoria: { type: 'string', example: 'Tecnología' },
          precio: { type: 'number', example: 750.0 },
          stock: { type: 'integer', example: 12 },
        },
      },
    },
  },
  paths: {
    '/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Iniciar sesión y generar token (15 min)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['usuario', 'password'],
                properties: {
                  usuario: { type: 'string', example: 'admin' },
                  password: { type: 'string', example: '123456' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Sesión iniciada correctamente con accessToken y refreshToken' },
          401: { description: 'Credenciales inválidas' },
        },
      },
    },
    '/productos': {
      get: {
        tags: ['Inventario'],
        summary: 'Listar productos paginados (20 por página)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', default: 0 } },
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'categoria', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: {
            description: 'Lista de productos',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Producto' } },
              },
            },
          },
        },
      },
      post: {
        tags: ['Inventario'],
        summary: 'Crear un producto',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Producto' },
            },
          },
        },
        responses: {
          201: { description: 'Producto creado' },
          409: { description: 'Conflicto: producto duplicado' },
        },
      },
    },
    '/sitios': {
      get: {
        tags: ['Sitios'],
        summary: 'Listar sitios del usuario activo (aislamiento por usuario)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'usuario', in: 'query', required: true, schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 0 } },
        ],
        responses: {
          200: {
            description: 'Lista paginada de sitios del usuario',
            content: {
              'application/json': {
                schema: { type: 'array', items: { $ref: '#/components/schemas/Sitio' } },
              },
            },
          },
        },
      },
      post: {
        tags: ['Sitios'],
        summary: 'Crear un sitio con coordenadas GPS y foto',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Sitio' },
            },
          },
        },
        responses: {
          201: { description: 'Sitio registrado correctamente' },
          409: { description: 'Error 409: Nombre ya registrado para este usuario' },
        },
      },
    },
    '/sitios/{id}': {
      patch: {
        tags: ['Sitios'],
        summary: 'Editar un sitio y actualizar su foto de galería',
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
        ],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/Sitio' },
            },
          },
        },
        responses: {
          200: { description: 'Sitio actualizado correctamente' },
          409: { description: 'Error 409: Nombre ya registrado' },
        },
      },
    },
  },
};

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.get('/api/docs.json', (req, res) => {
  res.json(swaggerDocument);
});

const obtenerIpLocal = () => {
  const interfaces = os.networkInterfaces();
  for (const nombre of Object.keys(interfaces)) {
    for (const red of interfaces[nombre]) {
      if (red.family === 'IPv4' && !red.internal) {
        return red.address;
      }
    }
  }
  return 'localhost';
};

// Escucha en 0.0.0.0 para aceptar conexiones desde el navegador del celular
app.listen(PORT, '0.0.0.0', () => {
  const ip = obtenerIpLocal();
  console.log('==============================================');
  console.log(`Swagger local:   http://localhost:${PORT}/api/docs/`);
  console.log(`Desde tu celular: http://${ip}:${PORT}/api/docs/`);
  console.log('==============================================');
});