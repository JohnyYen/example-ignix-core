import { Hono } from 'hono';
import { 
  BaseService, 
  BaseRepository, 
  Result, 
  ok, 
  fail, 
  isSuccess,
  ServiceError 
} from '@ignix/core';

// ============== Domain ==============
interface User {
  id: number;
  name: string;
  email: string;
}

type CreateUserDto = Omit<User, 'id'>;
type UpdateUserDto = Partial<Pick<User, 'name' | 'email'>>;
type UserResponseDto = Pick<User, 'id' | 'name'>;

// ============== In-Memory Repository ==============
class UserRepository extends BaseRepository<User> {
  private users: User[] = [
    { id: 1, name: 'Johny', email: 'johny@example.com' },
    { id: 2, name: 'Alice', email: 'alice@example.com' },
  ];
  private nextId = 3;

  async findAll(): Promise<Result<User[], ServiceError>> {
    return ok([...this.users]);
  }

  async findById(id: number): Promise<Result<User | null, ServiceError>> {
    const user = this.users.find(u => u.id === id);
    return ok(user ?? null);
  }

  async create(data: CreateUserDto): Promise<Result<User, ServiceError>> {
    const user: User = { ...data, id: this.nextId++ };
    this.users.push(user);
    return ok(user);
  }

  async update(id: number, data: UpdateUserDto): Promise<Result<User, ServiceError>> {
    const index = this.users.findIndex(u => u.id === id);
    if (index === -1) {
      return fail({ type: 'not_found', message: `User ${id} not found` });
    }
    const updated = { ...this.users[index], ...data };
    this.users[index] = updated;
    return ok(updated);
  }

  async delete(id: number): Promise<Result<boolean, ServiceError>> {
    const index = this.users.findIndex(u => u.id === id);
    if (index === -1) {
      return fail({ type: 'not_found', message: `User ${id} not found` });
    }
    this.users.splice(index, 1);
    return ok(true);
  }
}

// ============== Service ==============
class UserService extends BaseService<User, CreateUserDto, UpdateUserDto, UserResponseDto> {
  async mapToResponse(entity: User): Promise<UserResponseDto> {
    return { id: entity.id, name: entity.name };
  }
}

// ============== App Setup ==============
const repo = new UserRepository();
const service = new UserService(repo);
const app = new Hono();

// ============== Routes ==============

// GET /users - List all users
app.get('/users', async (c) => {
  const result = await service.findAll();
  
  if (isSuccess(result)) {
    // Map to response DTO
    const users = await Promise.all(
      result.data.map(user => service.mapToResponse(user))
    );
    return c.json({ success: true, data: users });
  }
  
  return c.json({ success: false, error: result.error }, 404);
});

// GET /users/:id - Get user by ID
app.get('/users/:id', async (c) => {
  const id = parseInt(c.req.param('id'));
  const result = await service.findById(id);
  
  if (isSuccess(result)) {
    if (!result.data) {
      return c.json({ success: false, error: { type: 'not_found', message: 'User not found' } }, 404);
    }
    const user = await service.mapToResponse(result.data);
    return c.json({ success: true, data: user });
  }
  
  return c.json({ success: false, error: result.error }, 404);
});

// POST /users - Create user
app.post('/users', async (c) => {
  const body = await c.req.json() as CreateUserDto;
  
  if (!body.name || !body.email) {
    return c.json({ success: false, error: { type: 'validation', message: 'name and email required' } }, 400);
  }
  
  const result = await service.create(body);
  
  if (isSuccess(result)) {
    const user = await service.mapToResponse(result.data);
    return c.json({ success: true, data: user }, 201);
  }
  
  return c.json({ success: false, error: result.error }, 400);
});

// PUT /users/:id - Update user
app.put('/users/:id', async (c) => {
  const id = parseInt(c.req.param('id'));
  const body = await c.req.json() as UpdateUserDto;
  
  const result = await service.update(id, body);
  
  if (isSuccess(result)) {
    const user = await service.mapToResponse(result.data);
    return c.json({ success: true, data: user });
  }
  
  return c.json({ success: false, error: result.error }, 404);
});

// DELETE /users/:id - Delete user
app.delete('/users/:id', async (c) => {
  const id = parseInt(c.req.param('id'));
  const result = await service.delete(id);
  
  if (isSuccess(result)) {
    return c.json({ success: true, data: true });
  }
  
  return c.json({ success: false, error: result.error }, 404);
});

// ============== Start Server ==============
export default {
  port: 3000,
  fetch: app.fetch,
};

console.log('🚀 Hono example running on http://localhost:3000');