import path from 'path';
import swaggerJSDoc from 'swagger-jsdoc';
import { fileURLToPath } from 'url';
import { VERSION } from '@inkami/shared/version';
import { TagColors } from '@inkami/shared/interfaces/TagAttributes';
import { ActivityLevels, ActivityTypes } from '@inkami/shared/interfaces/ActivityAttributes';
import { BookFormats, BookKinds } from '@inkami/shared/interfaces/BookAttributes';
import { SeriesTypes } from '@inkami/shared/interfaces/SeriesAttributes';

export const openapiSpec = swaggerJSDoc({
    definition: {
        openapi: '3.0.3',
        info: { title: 'Inkami API', version: VERSION },
        servers: [
            { url: 'http://localhost:3000/api/v1/' },
            { url: 'http://localhost:52000/api/v1/' },
        ],
        components: {
            securitySchemes: {
                api_key: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
                bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
            },
            schemas: {
                // --- Enums ---
                UserRole: { type: 'string', enum: ['admin', 'user'] },
                ContentRating: {
                    type: 'string',
                    enum: ['safe', 'suggestive', 'erotica', 'pornographic'],
                },
                SeriesType: { type: 'string', enum: SeriesTypes },
                SeriesStatus: {
                    type: 'string',
                    enum: ['ongoing', 'completed', 'hiatus', 'cancelled'],
                },
                ReadingDirection: { type: 'string', enum: ['ltr', 'rtl'] },
                BookFormat: { type: 'string', enum: BookFormats },
                BookKind: { type: 'string', enum: BookKinds },
                ActivityLevel: { type: 'string', enum: ActivityLevels },
                ActivityType: {
                    type: 'string',
                    enum: ActivityTypes,
                },
                MetaDataProvider: {
                    type: 'string',
                    enum: ['mangabaka-local', 'mangabaka-api', 'mangadex'],
                    example: 'mangabaka-local',
                },

                // --- Auth ---
                AuthTokens: {
                    type: 'object',
                    description:
                        'refreshToken, refreshExpiresAt and tokenType are only returned for client "app". Web clients get the refresh token as a cookie.',
                    properties: {
                        message: { type: 'string', example: 'Login successful' },
                        tokenType: { type: 'string', example: 'Bearer' },
                        accessToken: { type: 'string' },
                        expiresIn: {
                            type: 'integer',
                            description: 'Access token lifetime in seconds',
                            example: 600,
                        },
                        refreshToken: { type: 'string' },
                        refreshExpiresAt: { type: 'string', format: 'date-time' },
                    },
                },

                // --- Core ---
                User: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer', example: 1 },
                        username: { type: 'string', example: 'alice' },
                        password: { type: 'string', example: 'hashed', writeOnly: true },
                        created_at: { type: 'string', format: 'date-time' },
                        updated_at: { type: 'string', format: 'date-time' },
                        role: { $ref: '#/components/schemas/UserRole' },
                        opds_password: { type: 'string', example: 'hashed', writeOnly: true },
                        max_content_rating: { $ref: '#/components/schemas/ContentRating' },
                    },
                },
                SanitizedUser: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        username: { type: 'string' },
                        created_at: { type: 'string', format: 'date-time' },
                        updated_at: { type: 'string', format: 'date-time' },
                        role: { $ref: '#/components/schemas/UserRole' },
                        max_content_rating: { $ref: '#/components/schemas/ContentRating' },
                        shelf_ids: {
                            type: 'array',
                            description: 'Only included when listing users as admin.',
                            items: { type: 'integer' },
                        },
                    },
                },
                Shelf: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        name: { type: 'string' },
                        is_default: { type: 'boolean' },
                        folders: {
                            type: 'array',
                            items: {
                                type: 'object',
                                properties: {
                                    id: { type: 'integer' },
                                    path: { type: 'string' },
                                    online: { type: 'boolean' },
                                    last_checked_at: { type: 'string', format: 'date-time' },
                                    seriesCount: { type: 'integer' },
                                },
                            },
                        },
                    },
                },
                Me: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        username: { type: 'string' },
                        role: { $ref: '#/components/schemas/UserRole' },
                    },
                },

                TagColor: { type: 'string', enum: Object.values(TagColors), example: 'normal' },

                Tag: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer', example: 1 },
                        slug: { type: 'string', example: 'slice-of-life' },
                        name: { type: 'string', example: 'Slice of Life' },
                        color: { $ref: '#/components/schemas/TagColor' },
                    },
                },

                Series: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        title: {
                            type: 'string',
                            example: 'One Piece',
                            description:
                                'Main title of the series. This is the name of the folder on disk and will not be changed by metadata updates.',
                        },
                        display_title: {
                            type: 'string',
                            nullable: true,
                            example: 'One Piece (My favoritee!)',
                            description: 'User-defined title for display purposes',
                        },
                        alt_title: {
                            type: 'string',
                            nullable: true,
                            example: 'ワンピース',
                            description: 'Alternative title in original language',
                        },
                        description: {
                            type: 'string',
                            nullable: true,
                            example: 'A story about pirates...',
                            description: 'Description or synopsis of the series',
                        },
                        tags: {
                            type: 'string',
                            description: 'Comma-separated list of tag names',
                            nullable: true,
                            deprecated: true,
                        },
                        Tags: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/Tag' },
                            nullable: true,
                        },
                        content_rating: { $ref: '#/components/schemas/ContentRating' },
                        nsfw: {
                            type: 'boolean',
                        },
                        cover: {
                            type: 'string',
                            nullable: true,
                            example: 'One Piece/cover.jpg',
                            description:
                                'Path to the cover image file relative to the series folder. Not actively used anymore',
                            deprecated: true,
                        },
                        author: { type: 'string', nullable: true, example: 'Eiichiro Oda' },
                        artist: { type: 'string', nullable: true, example: 'Eiichiro Oda' },
                        status: { $ref: '#/components/schemas/SeriesStatus' },
                        type: { $ref: '#/components/schemas/SeriesType', nullable: true },
                        language: { type: 'string', nullable: true },
                        reading_direction: { $ref: '#/components/schemas/ReadingDirection' },
                        mangabaka_id: { type: 'string', nullable: true, example: '377' },
                        mangadex_id: {
                            type: 'string',
                            nullable: true,
                            example: 'a1c7c817-4e59-43b7-9365-09675a149a6f',
                        },
                        anilist_id: { type: 'string', nullable: true, example: '30013' },
                        mal_id: {
                            type: 'string',
                            nullable: true,
                            example: '13',
                            description: 'MyAnimeList ID',
                        },
                        mangaupdates_id: { type: 'string', nullable: true, example: 'pb8uwds' },
                        kitsu_id: { type: 'string', nullable: true, example: '38' },
                        created_at: { type: 'string', format: 'date-time' },
                        updated_at: { type: 'string', format: 'date-time' },
                    },
                },
                SeriesWithBookCounts: {
                    allOf: [
                        { $ref: '#/components/schemas/Series' },
                        {
                            type: 'object',
                            properties: {
                                bookCount: { type: 'integer', example: 42 },
                                volumeCount: { type: 'integer', example: 4 },
                                chapterCount: { type: 'integer', example: 38 },
                            },
                        },
                    ],
                },

                Book: {
                    type: 'object',
                    properties: {
                        id: { type: 'string' },
                        series_id: { type: 'string' },
                        format: { $ref: '#/components/schemas/BookFormat' },
                        kind: { $ref: '#/components/schemas/BookKind' },
                        volume_number: { type: 'number', nullable: true },
                        chapter_start: { type: 'number', nullable: true },
                        chapter_end: { type: 'number', nullable: true },
                        sort_key: { type: 'number' },
                        title: { type: 'string', nullable: true },
                        release_date: { type: 'string', format: 'date-time', nullable: true },
                        file_path: { type: 'string' },
                        total_pages: { type: 'integer' },
                        cover_version: { type: 'integer' },
                        created_at: { type: 'string', format: 'date-time' },
                        updated_at: { type: 'string', format: 'date-time' },
                    },
                },
                BookWithProgress: {
                    allOf: [
                        { $ref: '#/components/schemas/Book' },
                        {
                            type: 'object',
                            properties: {
                                page: { type: 'integer' },
                                progression: { type: 'number', minimum: 0, maximum: 1 },
                                completed: { type: 'boolean' },
                            },
                        },
                    ],
                },

                BookPage: {
                    type: 'object',
                    properties: {
                        items: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/BookWithProgress' },
                        },
                        total: { type: 'integer' },
                    },
                },

                ReadProgress: {
                    type: 'object',
                    properties: {
                        book_id: { type: 'string' },
                        user_id: { type: 'integer' },
                        page: { type: 'integer', nullable: true },
                        locator: { type: 'string', nullable: true },
                        progression: { type: 'number', minimum: 0, maximum: 1 },
                        completed: { type: 'boolean' },
                    },
                },

                NextBookToRead: {
                    type: 'object',
                    properties: {
                        nextBookId: { type: 'string' },
                        page: { type: 'integer' },
                        totalPages: { type: 'integer' },
                        kind: { $ref: '#/components/schemas/BookKind' },
                        volumeNumber: { type: 'number', nullable: true },
                        chapterStart: { type: 'number', nullable: true },
                        chapterEnd: { type: 'number', nullable: true },
                        title: { type: 'string', nullable: true },
                        readBooks: { type: 'integer' },
                        totalBooks: { type: 'integer' },
                    },
                },

                ContinueReadingData: {
                    type: 'object',
                    properties: {
                        book_id: { type: 'string' },
                        book_title: { type: 'string', nullable: true },
                        kind: { $ref: '#/components/schemas/BookKind' },
                        volume_number: { type: 'number', nullable: true },
                        chapter_start: { type: 'number', nullable: true },
                        chapter_end: { type: 'number', nullable: true },
                        total_pages: { type: 'integer' },
                        page: { type: 'integer' },
                        progression: { type: 'number', minimum: 0, maximum: 1 },
                        series_id: { type: 'string' },
                        series_title: { type: 'string' },
                        series_cover_version: { type: 'integer' },
                        series_content_rating: {
                            allOf: [{ $ref: '#/components/schemas/ContentRating' }],
                            nullable: true,
                        },
                        last_read_time: { type: 'string', format: 'date-time' },
                    },
                },

                BookReaderData: {
                    type: 'object',
                    properties: {
                        book: {
                            $ref: '#/components/schemas/Book',
                        },
                        series: {
                            $ref: '#/components/schemas/Series',
                        },
                        nextBookId: { type: 'string', nullable: true },
                    },
                },

                Activity: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        user_id: { type: 'integer', nullable: true },
                        level: { $ref: '#/components/schemas/ActivityLevel' },
                        name: { type: 'string' },
                        overview: { type: 'string', nullable: true },
                        type: { $ref: '#/components/schemas/ActivityType' },
                        created_at: { type: 'string', format: 'date-time' },
                        updated_at: { type: 'string', format: 'date-time' },
                    },
                },
                ActivityWithUser: {
                    allOf: [
                        { $ref: '#/components/schemas/Activity' },
                        {
                            type: 'object',
                            properties: {
                                user: {
                                    type: 'object',
                                    properties: {
                                        id: { type: 'integer' },
                                        username: { type: 'string' },
                                    },
                                },
                            },
                        },
                    ],
                },

                ScanResult: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean', example: true },
                        foundSeries: { type: 'integer', example: 5 },
                        foundBooks: { type: 'integer', example: 20 },
                        timeElapsed: { type: 'string', example: '1500ms' },
                    },
                },
                DryRunScanResult: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean', example: true },
                        foundSeries: { type: 'integer', example: 5 },
                        foundBooks: { type: 'integer', example: 20 },
                        timeElapsed: { type: 'string', example: '1500ms' },
                        series: {
                            type: 'array',
                            items: { $ref: '#/components/schemas/Series' },
                        },
                    },
                },
                SeriesScanResult: {
                    type: 'object',
                    properties: {
                        success: { type: 'boolean', example: true },
                        foundBooks: { type: 'integer', example: 5 },
                        timeElapsed: { type: 'string', example: '1500ms' },
                        series: { $ref: '#/components/schemas/Series' },
                    },
                },

                ScanJob: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        kind: { type: 'string', enum: ['fullscan', 'seriesScan'] },
                        status: {
                            type: 'string',
                            enum: ['queued', 'running', 'succeeded', 'failed'],
                        },
                        phase: {
                            type: 'string',
                            enum: [
                                'enumerating',
                                'scanning',
                                'metadata',
                                'downloading-db',
                                'writing',
                                'finalizing',
                            ],
                        },
                        progress: { type: 'number', format: 'float', minimum: 0, maximum: 1 },
                        totalSeries: { type: 'integer', nullable: true },
                        scannedSeries: { type: 'integer', nullable: true },
                        scannedBooks: { type: 'integer', nullable: true },
                        totalBooks: { type: 'integer', nullable: true },
                        fetchedMetadata: { type: 'integer', nullable: true },
                        savedBooks: { type: 'integer', nullable: true },
                        startedAt: { type: 'string', format: 'date-time', nullable: true },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                        finishedAt: { type: 'string', format: 'date-time', nullable: true },
                        userId: { type: 'integer' },
                        error: { type: 'string', nullable: true },
                    },
                },

                RefreshTokensAttributes: {
                    type: 'object',
                    properties: {
                        id: { type: 'integer' },
                        user_id: { type: 'integer' },
                        user_agent: { type: 'string' },
                        ip: { type: 'string' },
                        issued_at: { type: 'string', format: 'date-time' },
                        expires_at: { type: 'string', format: 'date-time' },
                        revoked_at: { type: 'string', format: 'date-time', nullable: true },
                        consumed_at: { type: 'string', format: 'date-time', nullable: true },
                        parent_id: { type: 'integer', nullable: true },
                        child_id: { type: 'integer', nullable: true },
                        current: {
                            type: 'boolean',
                            description: 'Whether this is the session making the request',
                        },
                    },
                },

                UserUpdateRequest: {
                    type: 'object',
                    required: [],
                    properties: {
                        username: {
                            type: 'string',
                            example: 'alice',
                        },
                        password: {
                            type: 'string',
                            example: 'securepassword',
                        },
                        role: {
                            $ref: '#/components/schemas/UserRole',
                        },
                        max_content_rating: {
                            $ref: '#/components/schemas/ContentRating',
                        },
                        shelf_ids: {
                            type: 'array',
                            description: 'IDs of the shelves the user can access. Admin only.',
                            items: { type: 'integer' },
                        },
                    },
                },
            },
            responses: {
                400: {
                    description: 'Bad Request',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    error: { type: 'string', example: 'Bad Request' },
                                },
                            },
                        },
                    },
                },
                401: {
                    description: 'Unauthorized',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    error: { type: 'string', example: 'Unauthorized' },
                                },
                            },
                        },
                    },
                },
                403: {
                    description: 'Forbidden - User is not an admin',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    error: { type: 'string', example: 'Forbidden' },
                                },
                            },
                        },
                    },
                },
                404: {
                    description: 'Not Found',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    error: { type: 'string', example: 'Not Found' },
                                },
                            },
                        },
                    },
                },
                500: {
                    description: 'Internal Server Error',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    error: { type: 'string', example: 'Internal Server Error' },
                                },
                            },
                        },
                    },
                },
            },
        },
        security: [{ api_key: [] }, { bearer: [] }],
        tags: [
            {
                name: 'Series',
                description: 'Series related endpoints',
            },
            {
                name: 'Books',
                description: 'Book related endpoints',
            },
            {
                name: 'Reading',
                description: 'Reading state related endpoints',
            },
            {
                name: 'Users',
                description: 'User related endpoints',
            },
            {
                name: 'UserSettings',
                description: 'User settings related endpoints',
            },
            {
                name: 'ReadingLists',
                description: "User's reading list related endpoints",
            },
            {
                name: 'Home',
                description: 'Home screen rows and recommendations',
            },
            {
                name: 'Tags',
                description: 'Tag related endpoints',
            },
            {
                name: 'Activities',
                description: 'Activity related endpoints',
            },
            {
                name: 'Scan',
                description: 'Scan related endpoints',
            },
            {
                name: 'Metadata',
                description: 'Metadata fetching related endpoints',
            },
            {
                name: 'Settings',
                description: 'Server settings related endpoints',
            },
            {
                name: 'API Keys',
                description: 'API key related endpoints',
            },
            {
                name: 'Webhooks',
                description: 'Webhook management endpoints',
            },
            {
                name: 'Branding',
                description: 'Server name and logo',
            },
            {
                name: 'Auth',
                description: 'Authentication related endpoints',
            },
            {
                name: 'TOTP',
                description: 'Two-Factor Authentication related endpoints',
            },
            {
                name: 'Misc',
                description: 'Miscellaneous endpoints',
            },
        ],
    },
    apis: [path.join(path.dirname(fileURLToPath(import.meta.url)), '**/*.ts')],
});
