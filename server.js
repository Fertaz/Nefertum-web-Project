const http = require('http');
const fs = require('fs');
const path = require('path');
const db = require('./db.js');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff'
};

const DEFAULT_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin'
};

const loginAttempts = new Map();
function checkLoginRateLimit(ip) {
  const now = Date.now();
  const record = loginAttempts.get(ip) || { count: 0, resetAt: now + 15 * 60 * 1000 };
  if (now > record.resetAt) {
    record.count = 0;
    record.resetAt = now + 15 * 60 * 1000;
  }
  if (record.count >= 5) return false;
  record.count++;
  loginAttempts.set(ip, record);
  return true;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => {
      data += chunk;
      if (data.length > 2e6) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (err) {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...DEFAULT_SECURITY_HEADERS,
    ...extraHeaders
  });
  res.end(JSON.stringify(payload));
}

function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      const key = parts.shift().trim();
      try {
        list[key] = decodeURIComponent(parts.join('='));
      } catch (e) {
        list[key] = parts.join('=');
      }
    });
  }
  return list;
}

function getAuthSession(req) {
  // Check Authorization Bearer header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const session = db.getSession(token);
    if (session) return session;
  }

  // Check cookie
  const cookies = parseCookies(req);
  if (cookies.nefertum_session) {
    const session = db.getSession(cookies.nefertum_session);
    if (session) return session;
  }

  return null;
}

function requireAuth(req, res) {
  const session = getAuthSession(req);
  if (!session) {
    sendJson(res, 401, { error: 'Authentication required' });
    return null;
  }
  return session;
}

function requireRole(req, res, allowedRoles) {
  const session = requireAuth(req, res);
  if (!session) return null;
  if (!allowedRoles.includes(session.role)) {
    sendJson(res, 403, {
      error: `Access restricted. Role '${session.role}' is not authorized for this action.`
    });
    return null;
  }
  return session;
}

const server = http.createServer(async (req, res) => {
  let cleanUrl = req.url.split('?')[0].split('#')[0];

  // Gracefully handle prefix mount points like /gesso or /corbel
  if (cleanUrl === '/gesso' || cleanUrl === '/corbel') {
    res.writeHead(301, { Location: cleanUrl + '/' });
    return res.end();
  }

  if (cleanUrl.startsWith('/gesso/')) {
    cleanUrl = cleanUrl.slice(6) || '/';
  } else if (cleanUrl.startsWith('/corbel/')) {
    cleanUrl = cleanUrl.slice(7) || '/';
  }

  // ==================== REST API ROUTES ====================
  if (cleanUrl.startsWith('/api/')) {
    try {
      // 1. Auth Registration (Public: Strictly assigns role 'customer')
      if (req.method === 'POST' && cleanUrl === '/api/auth/register') {
        const body = await readBody(req);
        const user = db.registerUser(body);
        const token = db.createSession(user);
        return sendJson(res, 201, { ok: true, user, token }, {
          'Set-Cookie': `nefertum_session=${token}; Path=/; HttpOnly; SameSite=Lax`
        });
      }

      // 2. Auth Login (Customer, Worker, Admin)
      if (req.method === 'POST' && cleanUrl === '/api/auth/login') {
        const clientIp = req.socket.remoteAddress || '127.0.0.1';
        if (!checkLoginRateLimit(clientIp)) {
          return sendJson(res, 429, { ok: false, error: 'Too many login attempts. Please wait 15 minutes.' });
        }
        const body = await readBody(req);
        const user = db.authenticateUser(body.email, body.password);
        if (!user) {
          return sendJson(res, 401, { ok: false, error: 'Invalid email or password' });
        }
        loginAttempts.delete(clientIp);
        const token = db.createSession(user);
        return sendJson(res, 200, { ok: true, user, token }, {
          'Set-Cookie': `nefertum_session=${token}; Path=/; HttpOnly; SameSite=Lax`
        });
      }

      // 3. Auth Me
      if (req.method === 'GET' && cleanUrl === '/api/auth/me') {
        const session = getAuthSession(req);
        if (!session) {
          return sendJson(res, 401, { ok: false, error: 'Not authenticated' });
        }
        const user = db.getUserById(session.userId);
        return sendJson(res, 200, { ok: true, user, role: session.role });
      }

      // 4. Auth Logout
      if (req.method === 'POST' && cleanUrl === '/api/auth/logout') {
        const session = getAuthSession(req);
        if (session) {
          db.deleteSession(session.token);
        }
        return sendJson(res, 200, { ok: true, success: true }, {
          'Set-Cookie': 'nefertum_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT'
        });
      }

      // 5. Customer Profile & Addresses
      if (cleanUrl === '/api/customer/profile') {
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          const user = db.getUserById(session.userId);
          return sendJson(res, 200, { ok: true, user });
        }
        if (req.method === 'PUT') {
          const body = await readBody(req);
          const updated = db.updateUserProfile(session.userId, body);
          return sendJson(res, 200, { ok: true, user: updated });
        }
      }

      // 6. Orders: List & Create
      if (cleanUrl === '/api/orders' && req.method === 'GET') {
        const session = requireAuth(req, res);
        if (!session) return;
        const orders = db.getOrders(session.userId, session.role);
        return sendJson(res, 200, { ok: true, orders });
      }

      if (cleanUrl === '/api/orders' && req.method === 'POST') {
        const session = getAuthSession(req);
        const userId = session ? session.userId : 'guest';
        const body = await readBody(req);
        const order = db.createOrder(userId, body);
        return sendJson(res, 201, { ok: true, order });
      }

      // 7. Orders: Specific Order
      const orderMatch = cleanUrl.match(/^\/api\/orders\/([^/]+)$/);
      if (orderMatch) {
        const orderId = orderMatch[1];
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          const order = db.getOrderById(orderId, session.userId, session.role);
          if (!order) {
            return sendJson(res, 404, { error: 'Order not found or unauthorized' });
          }
          return sendJson(res, 200, { order });
        }
      }

      // 8. Order Status update endpoint: PUT /api/orders/:id/status
      const orderStatusMatch = cleanUrl.match(/^\/api\/orders\/([^/]+)\/status$/);
      if (orderStatusMatch && req.method === 'PUT') {
        const orderId = orderStatusMatch[1];
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const body = await readBody(req);
        const updated = db.updateOrderStatus(orderId, body.status, session.role);
        return sendJson(res, 200, { order: updated });
      }

      // 9a. Concierge Chat Threads (Worker & Admin only)
      if (cleanUrl === '/api/chat/threads' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const threads = db.getConciergeThreads(session.role);
        return sendJson(res, 200, { ok: true, threads });
      }

      // 9b. Customer & Staff Concierge Chat: GET & POST /api/chat
      if (cleanUrl === '/api/chat') {
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          try {
            const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
            const queryCustId = urlObj.searchParams.get('customerId');
            const targetCustId = (['worker', 'admin'].includes(session.role) && queryCustId)
              ? queryCustId
              : session.userId;
            const messages = db.getCustomerChat(targetCustId, session.userId, session.role);
            return sendJson(res, 200, { ok: true, messages });
          } catch (err) {
            return sendJson(res, 403, { ok: false, error: err.message });
          }
        }

        if (req.method === 'POST') {
          try {
            const body = await readBody(req);
            const targetCustId = session.role === 'customer' ? session.userId : body.customerId;
            const chatMsg = db.addChatMessage({
              customerId: targetCustId,
              orderId: body.orderId || null,
              senderId: session.userId,
              senderName: session.name,
              senderRole: session.role,
              message: body.message
            });
            return sendJson(res, 201, { ok: true, message: chatMsg });
          } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
          }
        }
      }

      // 9c. Order-Linked Chat (Legacy & Specific order modal)
      const chatMatch = cleanUrl.match(/^\/api\/chat\/([^/]+)$/);
      if (chatMatch && cleanUrl !== '/api/chat/threads') {
        const orderId = chatMatch[1];
        const session = requireAuth(req, res);
        if (!session) return;

        if (req.method === 'GET') {
          try {
            const messages = db.getOrderChat(orderId, session.userId, session.role);
            return sendJson(res, 200, { ok: true, messages });
          } catch (err) {
            return sendJson(res, 403, { ok: false, error: err.message });
          }
        }
        if (req.method === 'POST') {
          try {
            const body = await readBody(req);
            const chatMsg = db.addOrderChatMessage(
              orderId,
              session.userId,
              session.name,
              session.role,
              body.message
            );
            return sendJson(res, 201, { ok: true, message: chatMsg });
          } catch (err) {
            return sendJson(res, 403, { ok: false, error: err.message });
          }
        }
      }

      // 10. Staff View All Chats: GET /api/admin/chats
      if (cleanUrl === '/api/admin/chats' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const chats = db.getAllChats(session.role);
        return sendJson(res, 200, { chats });
      }

      // 11. Admin User Management: GET /api/admin/users
      if (cleanUrl === '/api/admin/users' && req.method === 'GET') {
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const users = db.getUsers();
        return sendJson(res, 200, { users });
      }

      // 12. Admin Assign/Revoke Worker Role: PUT /api/admin/users/:id/role
      const userRoleMatch = cleanUrl.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
      if (userRoleMatch && req.method === 'PUT') {
        const targetUserId = userRoleMatch[1];
        const session = requireRole(req, res, ['admin']);
        if (!session) return;
        const body = await readBody(req);
        const updated = db.updateUserRole(session.userId, targetUserId, body.role);
        return sendJson(res, 200, { user: updated });
      }

      // 13. Products Stock (Worker & Admin only)
      if (cleanUrl === '/api/products/stock' && req.method === 'GET') {
        const session = requireRole(req, res, ['worker', 'admin']);
        if (!session) return;
        const stock = db.getStock();
        return sendJson(res, 200, { stock });
      }

      // Fallback for unhandled API routes
      return sendJson(res, 404, { error: 'API endpoint not found' });
    } catch (err) {
      console.error('API Error:', err);
      return sendJson(res, 400, { ok: false, error: err.message || 'Internal Server Error' });
    }
  }

  // ==================== STATIC FILE & PAGE SERVING ====================
  let decodedUrl;
  try {
    decodedUrl = decodeURIComponent(cleanUrl);
  } catch (e) {
    decodedUrl = cleanUrl;
  }

  let filePath;
  if (decodedUrl === '/admin' || decodedUrl === '/dashboard' || decodedUrl.startsWith('/admin/') || decodedUrl.startsWith('/dashboard/')) {
    filePath = path.join(ROOT, 'admin.html');
  } else {
    filePath = path.join(ROOT, decodedUrl === '/' ? 'index.html' : decodedUrl);
  }

  // Prevent directory traversal
  const safeRoot = ROOT.endsWith(path.sep) ? ROOT : ROOT + path.sep;
  if (filePath !== ROOT && !filePath.startsWith(safeRoot)) {
    res.statusCode = 403;
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const ext = path.extname(cleanUrl).toLowerCase();
      if (ext || cleanUrl.startsWith('/assets/')) {
        res.statusCode = 404;
        return res.end('Not Found');
      }
      // SPA fallback
      filePath = path.join(ROOT, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ...DEFAULT_SECURITY_HEADERS
    });
    fs.createReadStream(filePath).pipe(res);
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Nefertum Luxury Fragrance House running at http://localhost:${PORT}/`);
  });
}

module.exports = server;
