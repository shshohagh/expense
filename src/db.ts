import Database from 'better-sqlite3';
import path from 'path';
import bcrypt from 'bcryptjs';

const db = new Database('database.sqlite');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    name TEXT,
    role TEXT DEFAULT 'USER',
    status TEXT DEFAULT 'PENDING',
    currency TEXT DEFAULT 'USD',
    language TEXT DEFAULT 'en',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    type TEXT CHECK(type IN ('INCOME', 'EXPENSE')) NOT NULL,
    amount REAL NOT NULL,
    categoryId INTEGER,
    category TEXT, -- Keep for migration
    date TEXT NOT NULL,
    description TEXT,
    status TEXT DEFAULT 'ACTIVE',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME,
    FOREIGN KEY (userId) REFERENCES users(id),
    FOREIGN KEY (categoryId) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS recurring_transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    type TEXT CHECK(type IN ('INCOME', 'EXPENSE')) NOT NULL,
    amount REAL NOT NULL,
    categoryId INTEGER,
    category TEXT, -- Keep for migration
    frequency TEXT CHECK(frequency IN ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY')) NOT NULL,
    startDate TEXT NOT NULL,
    nextDate TEXT NOT NULL,
    description TEXT,
    active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME,
    FOREIGN KEY (userId) REFERENCES users(id),
    FOREIGN KEY (categoryId) REFERENCES categories(id)
  );

  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER, -- NULL for global/default categories
    name TEXT NOT NULL,
    type TEXT CHECK(type IN ('INCOME', 'EXPENSE')) NOT NULL,
    deleted_at DATETIME,
    FOREIGN KEY (userId) REFERENCES users(id),
    UNIQUE(userId, name, type)
  );

  CREATE TABLE IF NOT EXISTS role_permissions (
    role TEXT PRIMARY KEY,
    permissions TEXT NOT NULL -- JSON array of permission strings
  );

  CREATE TABLE IF NOT EXISTS user_activity (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    userEmail TEXT,
    action TEXT NOT NULL,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (userId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    categoryId INTEGER NOT NULL,
    amount REAL NOT NULL,
    period TEXT CHECK(period IN ('MONTHLY', 'YEARLY')) DEFAULT 'MONTHLY',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME,
    FOREIGN KEY (userId) REFERENCES users(id),
    FOREIGN KEY (categoryId) REFERENCES categories(id),
    UNIQUE(userId, categoryId, period)
  );

  CREATE TABLE IF NOT EXISTS loans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    borrowerName TEXT NOT NULL,
    mobileNumber TEXT,
    amount REAL NOT NULL,
    givenDate TEXT NOT NULL,
    expectedReturnDate TEXT NOT NULL,
    notes TEXT,
    status TEXT CHECK(status IN ('Pending', 'Partially Paid', 'Paid')) DEFAULT 'Pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME,
    FOREIGN KEY (userId) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS loan_repayments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    loanId INTEGER NOT NULL,
    repaymentAmount REAL NOT NULL,
    repaymentDate TEXT NOT NULL,
    note TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME,
    FOREIGN KEY (userId) REFERENCES users(id),
    FOREIGN KEY (loanId) REFERENCES loans(id)
  );

  CREATE TABLE IF NOT EXISTS borrowers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ownerId TEXT NOT NULL,
    fullName TEXT NOT NULL,
    mobileNumber TEXT,
    whatsAppNumber TEXT,
    email TEXT,
    address TEXT,
    companyName TEXT,
    notes TEXT,
    status TEXT DEFAULT 'Active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    name TEXT NOT NULL,
    companyName TEXT,
    mobileNumber TEXT,
    whatsAppNumber TEXT,
    email TEXT,
    address TEXT,
    notes TEXT,
    balance REAL DEFAULT 0,
    status TEXT DEFAULT 'Active',
    partyType TEXT DEFAULT 'Client',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS client_ledgers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    clientId TEXT NOT NULL,
    clientName TEXT,
    date TEXT NOT NULL,
    type TEXT NOT NULL,
    description TEXT,
    debit REAL DEFAULT 0,
    credit REAL DEFAULT 0,
    runningBalance REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    clientId TEXT NOT NULL,
    clientName TEXT,
    projectName TEXT NOT NULL,
    totalAmount REAL DEFAULT 0,
    advanceAmount REAL DEFAULT 0,
    dueAmount REAL DEFAULT 0,
    deliveryDate TEXT,
    status TEXT DEFAULT 'Pending',
    notes TEXT,
    projectType TEXT,
    description TEXT,
    startDate TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    clientId TEXT NOT NULL,
    clientName TEXT,
    serviceName TEXT NOT NULL,
    planName TEXT,
    billingCycle TEXT DEFAULT 'Monthly',
    amount REAL DEFAULT 0,
    startDate TEXT,
    nextBillingDate TEXT,
    status TEXT DEFAULT 'Active',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ownerId TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT,
    category TEXT,
    description TEXT,
    monthlyPrice REAL DEFAULT 0,
    yearlyPrice REAL DEFAULT 0,
    price REAL DEFAULT 0,
    stock INTEGER DEFAULT 0,
    unit TEXT,
    status TEXT DEFAULT 'Active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS receivables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    clientName TEXT NOT NULL,
    mobileNumber TEXT,
    totalAmount REAL DEFAULT 0,
    paidAmount REAL DEFAULT 0,
    dueAmount REAL DEFAULT 0,
    invoiceNumber TEXT,
    issueDate TEXT,
    dueDate TEXT,
    status TEXT DEFAULT 'Unpaid',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS payment_collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    clientName TEXT NOT NULL,
    mobileNumber TEXT,
    amount REAL DEFAULT 0,
    paymentMethod TEXT,
    referenceNumber TEXT,
    paymentDate TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS quotations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId TEXT NOT NULL,
    quotationNumber TEXT NOT NULL,
    clientName TEXT NOT NULL,
    clientEmail TEXT,
    clientMobile TEXT,
    clientAddress TEXT,
    date TEXT NOT NULL,
    validUntil TEXT,
    subtotal REAL DEFAULT 0,
    discount REAL DEFAULT 0,
    tax REAL DEFAULT 0,
    totalAmount REAL DEFAULT 0,
    status TEXT DEFAULT 'Draft',
    notes TEXT,
    terms TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS quotation_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quotationId INTEGER NOT NULL,
    userId TEXT NOT NULL,
    description TEXT NOT NULL,
    quantity REAL DEFAULT 1,
    unitPrice REAL DEFAULT 0,
    total REAL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (quotationId) REFERENCES quotations(id)
  );
`);

// Migrations: Add userEmail to user_activity if it doesn't exist
const activityTableInfo = db.prepare("PRAGMA table_info(user_activity)").all() as any[];
const activityColumns = activityTableInfo.map(c => c.name);
if (!activityColumns.includes('userEmail')) {
  db.exec("ALTER TABLE user_activity ADD COLUMN userEmail TEXT");
}

// Migrations: Add currency and language columns if they don't exist
const tableInfo = db.prepare("PRAGMA table_info(users)").all() as any[];
const columns = tableInfo.map(c => c.name);

if (!columns.includes('currency')) {
  db.exec("ALTER TABLE users ADD COLUMN currency TEXT DEFAULT 'USD'");
}
if (!columns.includes('language')) {
  db.exec("ALTER TABLE users ADD COLUMN language TEXT DEFAULT 'en'");
}

// Migration for transactions status
const transactionTableInfo = db.prepare("PRAGMA table_info(transactions)").all() as any[];
const transactionColumns = transactionTableInfo.map(c => c.name);
if (!transactionColumns.includes('status')) {
  db.exec("ALTER TABLE transactions ADD COLUMN status TEXT DEFAULT 'ACTIVE'");
}

// Migration for categoryId and userId
if (!transactionColumns.includes('categoryId')) {
  db.exec("ALTER TABLE transactions ADD COLUMN categoryId INTEGER REFERENCES categories(id)");
}

// Soft Delete Migrations
const tablesToSoftDelete = ['users', 'transactions', 'recurring_transactions', 'categories', 'budgets'];
for (const table of tablesToSoftDelete) {
  const info = db.prepare(`PRAGMA table_info(${table})`).all() as any[];
  const cols = info.map(c => c.name);
  if (!cols.includes('deleted_at')) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN deleted_at DATETIME`);
  }
}

const recurringTableInfo = db.prepare("PRAGMA table_info(recurring_transactions)").all() as any[];
const recurringColumns = recurringTableInfo.map(c => c.name);
if (!recurringColumns.includes('categoryId')) {
  db.exec("ALTER TABLE recurring_transactions ADD COLUMN categoryId INTEGER REFERENCES categories(id)");
}

const categoryTableInfo = db.prepare("PRAGMA table_info(categories)").all() as any[];
const categoryColumns = categoryTableInfo.map(c => c.name);
if (!categoryColumns.includes('userId')) {
  db.exec("ALTER TABLE categories ADD COLUMN userId INTEGER REFERENCES users(id)");
  // Remove old unique constraint if possible, but SQLite doesn't support easy DROP CONSTRAINT.
  // We'll just rely on the new table definition for new installs and this column for migrations.
}

// Data Migration: Map category names to IDs
const migrateCategories = () => {
  const transactions = db.prepare("SELECT id, category, type FROM transactions WHERE categoryId IS NULL").all() as any[];
  for (const t of transactions) {
    let cat = db.prepare("SELECT id FROM categories WHERE name = ? AND type = ?").get(t.category, t.type) as any;
    if (cat) {
      db.prepare("UPDATE transactions SET categoryId = ? WHERE id = ?").run(cat.id, t.id);
    }
  }

  const recurring = db.prepare("SELECT id, category, type FROM recurring_transactions WHERE categoryId IS NULL").all() as any[];
  for (const r of recurring) {
    let cat = db.prepare("SELECT id FROM categories WHERE name = ? AND type = ?").get(r.category, r.type) as any;
    if (cat) {
      db.prepare("UPDATE recurring_transactions SET categoryId = ? WHERE id = ?").run(cat.id, r.id);
    }
  }
};
migrateCategories();

// Seed default permissions
const permissionCount = db.prepare('SELECT COUNT(*) as count FROM role_permissions').get() as { count: number };
if (permissionCount.count === 0) {
  const insertPermission = db.prepare('INSERT INTO role_permissions (role, permissions) VALUES (?, ?)');
  insertPermission.run('USER', JSON.stringify([]));
  insertPermission.run('ADMIN', JSON.stringify(['manage_categories', 'export_data']));
  insertPermission.run('SUPER_ADMIN', JSON.stringify(['manage_users', 'manage_categories', 'export_data', 'view_admin_panel']));
}

// Seed default categories if empty
const categoryCount = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
if (categoryCount.count === 0) {
  const insertCategory = db.prepare('INSERT INTO categories (name, type) VALUES (?, ?)');
  const defaultCategories = [
    ['Salary', 'INCOME'],
    ['Freelance', 'INCOME'],
    ['Investment', 'INCOME'],
    ['Food', 'EXPENSE'],
    ['Transport', 'EXPENSE'],
    ['Rent', 'EXPENSE'],
    ['Utilities', 'EXPENSE'],
    ['Entertainment', 'EXPENSE'],
    ['Healthcare', 'EXPENSE'],
    ['Shopping', 'EXPENSE'],
  ];
  defaultCategories.forEach(([name, type]) => insertCategory.run(name, type));
}

// Seed Super Admin only from environment variable on fresh databases; preserve existing user credentials
const adminEmail = 'shshohagh4@gmail.com';
const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
const adminName = 'Super Admin';

const admin = db.prepare("SELECT id FROM users WHERE LOWER(TRIM(email)) = LOWER(?)").get(adminEmail);
if (!admin && adminPassword && adminPassword.length >= 6) {
  const hashedPassword = bcrypt.hashSync(adminPassword, 10);
  db.prepare("INSERT INTO users (email, password, name, role, status) VALUES (?, ?, ?, ?, ?)")
    .run(adminEmail, hashedPassword, adminName, 'SUPER_ADMIN', 'APPROVED');
  console.log('Super Admin seeded successfully.');
} else if (admin) {
  // Ensure the existing user retains SUPER_ADMIN role and APPROVED status without touching password hash
  db.prepare("UPDATE users SET role = 'SUPER_ADMIN', status = 'APPROVED' WHERE LOWER(TRIM(email)) = LOWER(?)")
    .run(adminEmail);
}

export default db;
