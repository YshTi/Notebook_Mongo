export const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'TODO API',
    description: 'Backend API for the full-stack TODO application',
    version: '1.0.0',
  },
  servers: [
    {
      url: 'http://localhost:8000',
      description: 'Local development server',
    },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'access_token',
        description: 'HttpOnly cookie containing the JWT session token',
      },
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Bearer token in Authorization header',
      },
    },
    schemas: {
      UserResponse: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          email: { type: 'string', example: 'user@example.com' },
          name: { type: 'string', nullable: true, example: 'John Doe' },
          is_verified: { type: 'boolean', example: false },
          created_at: { type: 'string', format: 'date-time', example: '2026-08-12T14:15:13.000Z' },
        },
      },
      TaskResponse: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 1 },
          user_id: { type: 'integer', nullable: true, example: 1 },
          title: { type: 'string', example: 'Create a backup' },
          description: { type: 'string', nullable: true, example: 'Backup database to cloud' },
          is_done: { type: 'boolean', example: false },
          priority: { type: 'integer', example: 5 },
          is_urgent: { type: 'boolean', example: false },
          completed_at: { type: 'string', format: 'date-time', nullable: true },
          deadline: { type: 'string', format: 'date-time', nullable: true },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      TaskStatsResponse: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 5 },
          done: { type: 'integer', example: 2 },
          undone: { type: 'integer', example: 3 },
          urgent: { type: 'integer', example: 1 },
        },
      },
    },
  },
  security: [
    {
      cookieAuth: [],
    },
    {
      bearerAuth: [],
    },
  ],
  paths: {
    '/api/auth/register': {
      post: {
        summary: 'Register a new user',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'newuser@example.com' },
                  password: { type: 'string', example: 'securepassword' },
                  name: { type: 'string', example: 'New User' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'User registered successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UserResponse' },
              },
            },
          },
          400: {
            description: 'Email already registered',
          },
          422: {
            description: 'Validation error (e.g. invalid email format or password too short)',
          },
        },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Login and start a session',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'user@example.com' },
                  password: { type: 'string', example: 'password123' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Login successful. Sets HttpOnly cookie access_token',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    access_token: { type: 'string' },
                    token_type: { type: 'string', example: 'bearer' },
                    user: { $ref: '#/components/schemas/UserResponse' },
                  },
                },
              },
            },
          },
          401: {
            description: 'Incorrect email or password',
          },
        },
      },
    },
    '/api/auth/logout': {
      post: {
        summary: 'Logout and clear session cookie',
        tags: ['Authentication'],
        responses: {
          200: {
            description: 'Logged out successfully',
          },
        },
      },
    },
    '/api/auth/me': {
      get: {
        summary: 'Get current logged in user details',
        tags: ['Authentication'],
        responses: {
          200: {
            description: 'Current user profile or null if unauthenticated',
            content: {
              'application/json': {
                schema: {
                  oneOf: [
                    { $ref: '#/components/schemas/UserResponse' },
                    { type: 'null' },
                  ],
                },
              },
            },
          },
        },
      },
    },
    '/api/auth/confirm/{token}': {
      get: {
        summary: 'Verify user email via token',
        tags: ['Authentication'],
        parameters: [
          {
            name: 'token',
            in: 'path',
            required: true,
            schema: { type: 'string' },
          },
        ],
        responses: {
          307: {
            description: 'Redirects to frontend confirmation status page',
          },
        },
      },
    },
    '/api/auth/profile': {
      put: {
        summary: 'Update user profile (name, email, or password)',
        tags: ['Authentication'],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string', example: 'Updated Name' },
                  email: { type: 'string', example: 'newemail@example.com' },
                  password: { type: 'string', example: 'newpassword123' },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Profile updated successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/UserResponse' },
              },
            },
          },
          400: {
            description: 'Email already in use',
          },
          401: {
            description: 'Not authenticated',
          },
          422: {
            description: 'Validation error',
          },
        },
      },
    },
    '/tasks': {
      get: {
        summary: 'List tasks',
        description: 'Lists tasks scoped to the current user (or public guest tasks if not logged in)',
        tags: ['Tasks'],
        parameters: [
          {
            name: 'search',
            in: 'query',
            schema: { type: 'string' },
            description: 'Search keyword matching title or description',
          },
          {
            name: 'status',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['all', 'done', 'undone', 'urgent'],
              default: 'all',
            },
            description: 'Filter tasks by status',
          },
          {
            name: 'sort',
            in: 'query',
            schema: {
              type: 'string',
              enum: ['created_desc', 'created_asc', 'priority_asc', 'priority_desc', 'deadline_asc', 'deadline_desc'],
              default: 'created_desc',
            },
            description: 'Sort order',
          },
        ],
        responses: {
          200: {
            description: 'List of tasks',
            content: {
              'application/json': {
                schema: {
                  type: 'array',
                  items: { $ref: '#/components/schemas/TaskResponse' },
                },
              },
            },
          },
        },
      },
      post: {
        summary: 'Create a new task',
        tags: ['Tasks'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title'],
                properties: {
                  title: { type: 'string', example: 'My New Task' },
                  description: { type: 'string', example: 'Task details...' },
                  priority: { type: 'integer', default: 5, minimum: 1, maximum: 10, example: 7 },
                  is_urgent: { type: 'boolean', default: false, example: false },
                  deadline: { type: 'string', format: 'date-time', example: '2026-08-20T12:00:00.000Z' },
                },
              },
            },
          },
        },
        responses: {
          201: {
            description: 'Task created successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TaskResponse' },
              },
            },
          },
          422: {
            description: 'Validation error (e.g. priority range 1-10, past deadline, or timezone missing)',
          },
        },
      },
    },
    '/tasks/stats': {
      get: {
        summary: 'Get task statistics',
        tags: ['Tasks'],
        responses: {
          200: {
            description: 'Task statistics count (total, done, undone, urgent) for the active scope',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TaskStatsResponse' },
              },
            },
          },
        },
      },
    },
    '/tasks/{id}': {
      get: {
        summary: 'Get task by ID',
        tags: ['Tasks'],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          200: {
            description: 'Task details',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TaskResponse' },
              },
            },
          },
          403: {
            description: 'Not authorized to access this task',
          },
          404: {
            description: 'Task not found',
          },
        },
      },
      patch: {
        summary: 'Update task by ID',
        tags: ['Tasks'],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string', nullable: true },
                  is_done: { type: 'boolean' },
                  priority: { type: 'integer', minimum: 1, maximum: 10 },
                  is_urgent: { type: 'boolean' },
                  deadline: { type: 'string', format: 'date-time', nullable: true },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Task updated successfully',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TaskResponse' },
              },
            },
          },
          403: {
            description: 'Not authorized to access this task',
          },
          404: {
            description: 'Task not found',
          },
          422: {
            description: 'Validation error',
          },
        },
      },
      delete: {
        summary: 'Delete task by ID',
        tags: ['Tasks'],
        parameters: [
          {
            name: 'id',
            in: 'path',
            required: true,
            schema: { type: 'integer' },
          },
        ],
        responses: {
          204: {
            description: 'Task deleted successfully (no content)',
          },
          403: {
            description: 'Not authorized to access this task',
          },
          404: {
            description: 'Task not found',
          },
        },
      },
    },
  },
};
