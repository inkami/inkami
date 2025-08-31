import swaggerJSDoc from 'swagger-jsdoc';

export const openapiSpec = swaggerJSDoc({
    definition: {
        openapi: '3.0.3',
        info: { title: 'Inkami API', version: '1.0.0' },
        servers: [{ url: 'http://localhost:3000/api/' }, { url: 'http://localhost:52000/api/' }],
        components: {
            securitySchemes: { api_key: { type: 'apiKey', in: 'header', name: 'X-API-Key' } },
        },
        security: [{ api_key: [] }],
    },
    apis: ['src/server/**/*.ts'],
});
