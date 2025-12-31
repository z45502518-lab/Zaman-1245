
import express from 'express';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import multer from 'multer';
import { fileURLToPath } from 'url';

// --- CONFIGURATION ---
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3001;
const DB_FILE = path.join(__dirname, process.env.DB_FILENAME || 'database.json');
const ERROR_LOG = path.join(__dirname, 'error_log.txt');
const UPLOAD_DIR = path.join(__dirname, 'uploads');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)){
    fs.mkdirSync(UPLOAD_DIR);
}

// --- APP SETUP ---
const app = express();
const upload = multer({ dest: UPLOAD_DIR }); // Temp storage for uploads

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// --- 1. ROBUST ERROR LOGGING ---
const logError = (error, context = 'General') => {
  const timestamp = new Date().toISOString();
  const errorMessage = `[${timestamp}] [${context}] ${error.stack || error}\n`;
  
  console.error(errorMessage);
  
  try {
    fs.appendFileSync(ERROR_LOG, errorMessage);
  } catch (err) {
    console.error("CRITICAL: Could not write to error log.", err);
  }
};

// --- 2. RETRY LOGIC (System Stability) ---
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function withRetry(operation, retries = 3, delay = 5000, context = 'Operation') {
  for (let i = 0; i < retries; i++) {
    try {
      return await operation();
    } catch (error) {
      logError(error, `${context} - Attempt ${i + 1} failed`);
      if (i === retries - 1) throw error;
      console.log(`[${context}] failed. Retrying in ${delay / 1000}s...`);
      await wait(delay);
    }
  }
}

// --- 3. PERSISTENCE MANAGER ---
class PersistenceManager {
  constructor(filePath) {
    this.filePath = filePath;
    this.init();
  }

  init() {
    try {
      if (!fs.existsSync(this.filePath)) {
        let defaultData;
        // Initialize DB with expected schema
        defaultData = { 
          products: [], 
          orders: [], 
          purchases: [], 
          ledger: [],
          notebook_entries: [], 
          security: { adminPin: '1234', staffPin: '0000' },
          preferences: { 
            allowNegativeStock: false, 
            showProfitOnPOS: true, 
            hideOutOfStockInPOS: false, 
            lowStockThreshold: 5 
          }
        };
        fs.writeFileSync(this.filePath, JSON.stringify(defaultData, null, 2), 'utf8');
        console.log(`✅ Initialized storage: ${this.filePath}`);
      }
    } catch (error) {
      logError(error, `Init ${this.filePath}`);
    }
  }

  read() {
    try {
      if (!fs.existsSync(this.filePath)) {
        return {};
      }
      const data = fs.readFileSync(this.filePath, 'utf8');
      return data ? JSON.parse(data) : {};
    } catch (error) {
      logError(error, `Read ${this.filePath}`);
      return {};
    }
  }

  // Atomic Write with fsync to prevent corruption on power loss
  write(data) {
    try {
      const tempFile = `${this.filePath}.tmp`;
      const fd = fs.openSync(tempFile, 'w');
      fs.writeSync(fd, JSON.stringify(data, null, 2));
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fs.renameSync(tempFile, this.filePath);
      return true;
    } catch (error) {
      logError(error, `Write ${this.filePath}`);
      return false;
    }
  }
}

const dbManager = new PersistenceManager(DB_FILE);

// --- 4. CALCULATION LOGIC (Data Integrity) ---
// Updated: Added trustStatus flag to prevent overriding valid manual statuses during import
const recalculateData = (data, trustStatus = false) => {
  console.log(`🔄 Running Recalculation (Trust Status: ${trustStatus})...`);
  
  if (data.orders) {
    data.orders = data.orders.map(order => {
      // 1. Ensure Numbers
      const total = Number(order.total) || 0;
      // FIX: Default to 0 if missing, strictly.
      const amountPaid = (order.amountPaid !== undefined && order.amountPaid !== null) ? Number(order.amountPaid) : 0;
      
      // 2. Validate Payment History vs Amount Paid
      let calculatedPaid = amountPaid;
      if (order.paymentHistory && Array.isArray(order.paymentHistory)) {
        const historySum = order.paymentHistory.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        // If history exists, it is the source of truth for 'paid', unless we are trusting the record explicitly.
        if (order.paymentHistory.length > 0 && !trustStatus) {
           calculatedPaid = historySum;
        }
      }

      // 3. Status Logic
      let status = order.status;
      const validStatuses = ['completed', 'pending', 'partial', 'refunded'];

      // LOGIC UPDATE: Respect "Pending" status specifically to avoid auto-complete over-correction.
      const isProtectedStatus = status === 'pending' || status === 'refunded';

      // If we do NOT trust status (generic calc), OR if status is invalid
      // BUT if it is a protected status (Pending/Refunded), we skip auto-calc unless invalid.
      if ((!trustStatus && !isProtectedStatus) || !validStatuses.includes(status)) {
          if (calculatedPaid >= total) {
            status = 'completed';
          } else if (calculatedPaid > 0) {
            status = 'partial';
          } else {
            status = 'pending';
          }
      } 
      // Else: We trust the imported 'status' field (Manual Override preservation)

      return {
        ...order,
        total,
        amountPaid: calculatedPaid,
        status
      };
    });
  }

  if (data.products) {
    data.products = data.products.map(p => ({
      ...p,
      price: Number(p.price) || 0,
      costPrice: Number(p.costPrice) || 0,
      stock: Number(p.stock) || 0
    }));
  }

  return data;
};

// --- API ENDPOINTS ---

app.get('/api/debug/memory', (req, res) => {
  const used = process.memoryUsage();
  res.json({
    rss: used.rss,
    heapTotal: used.heapTotal,
    heapUsed: used.heapUsed,
    external: used.external,
  });
});

app.get('/api/db', (req, res) => {
  try {
    const data = dbManager.read();
    res.json(data);
  } catch (err) {
    logError(err, 'GET /api/db');
    res.status(500).json({ error: 'Failed to retrieve data' });
  }
});

app.post('/api/db', (req, res) => {
  try {
    const success = dbManager.write(req.body);
    if (success) {
      res.json({ success: true });
    } else {
      throw new Error("Write operation returned false");
    }
  } catch (err) {
    logError(err, 'POST /api/db');
    res.status(500).json({ error: 'Failed to save data' });
  }
});

// --- RESTORE & RECALCULATE ROUTES ---

// 1. Raw File Restore (via Multer)
app.post('/api/upload-backup', upload.single('backup'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    console.log(`📦 Receiving raw backup: ${req.file.originalname}`);

    // 1. Read File directly from the uploaded path
    const fileContent = fs.readFileSync(req.file.path, 'utf8');
    
    // 2. Parse JSON
    let uploadedData;
    try {
      uploadedData = JSON.parse(fileContent);
    } catch (parseError) {
      throw new Error('Invalid JSON format in backup file');
    }

    // 3. Validation - Ensure it looks like our DB
    if (!uploadedData.products || !Array.isArray(uploadedData.orders)) {
      throw new Error('Invalid backup file schema: Missing products or orders');
    }

    // 4. Raw Save (No Calculation, exact overwrite)
    const success = dbManager.write(uploadedData);

    // 5. Cleanup Temp File
    fs.unlinkSync(req.file.path);

    if (success) {
      console.log('✅ Database restored via Raw Upload.');
      res.json(uploadedData); // Return data so frontend can sync
    } else {
      throw new Error('Disk write failed');
    }

  } catch (err) {
    // Cleanup even on error
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }
    logError(err, 'POST /api/upload-backup');
    res.status(500).json({ error: err.message || 'Restore failed' });
  }
});

// 2. Legacy JSON Body Restore (kept for compatibility if needed, but UI uses upload-backup)
app.post('/api/restore', (req, res) => {
  try {
    const rawData = req.body;
    console.log('📦 Restoring legacy JSON body backup...');
    
    if (!rawData || typeof rawData !== 'object') {
      return res.status(400).json({ error: 'Invalid backup format' });
    }

    const cleanData = recalculateData(rawData, true);
    const success = dbManager.write(cleanData);
    
    if (success) {
      console.log('✅ Backup restored (Legacy).');
      res.json(cleanData);
    } else {
      throw new Error("Disk write failed");
    }
  } catch (err) {
    logError(err, 'POST /api/restore');
    res.status(500).json({ error: 'Failed to restore backup' });
  }
});

// 2. Force Recalculate (Fix Mismatches)
app.post('/api/recalculate', (req, res) => {
  try {
    const db = dbManager.read();
    // FIX: Pass 'false' to trustStatus. This FORCES auto-correction of status based on math.
    // NOTE: recalculateData now protects "Pending" status even when trustStatus is false.
    const cleanData = recalculateData(db, false);
    const success = dbManager.write(cleanData);
    
    if (success) {
      res.json(cleanData);
    } else {
      throw new Error("Disk write failed during recalculation");
    }
  } catch (err) {
    logError(err, 'POST /api/recalculate');
    res.status(500).json({ error: 'Failed to recalculate data' });
  }
});

// 3. ONE-TIME FIX: Reset Pending Math
app.post('/api/debug/reset-pending-math', (req, res) => {
  try {
    console.log('🔧 Running One-Time Fix: Reset Pending Math');
    const db = dbManager.read();
    let fixedCount = 0;

    if (db.orders) {
      db.orders = db.orders.map(order => {
        if (order.status === 'pending') {
          fixedCount++;
          // Force amountPaid to 0 for Pending items to ensure Net Receivable logic works
          return { ...order, amountPaid: 0 }; 
        }
        return order;
      });
    }

    const success = dbManager.write(db);
    if (success) {
      console.log(`✅ Fixed ${fixedCount} pending transactions.`);
      res.json({ success: true, fixedCount, data: db });
    } else {
      throw new Error("Disk write failed during pending reset");
    }
  } catch (err) {
    logError(err, 'POST /api/debug/reset-pending-math');
    res.status(500).json({ error: 'Failed to reset pending math' });
  }
});

// --- SAFE DELETE ROUTES ---

// 1. DELETE TRANSACTION (Orders)
app.delete('/api/transactions/:id', (req, res) => {
  try {
    const idToDelete = String(req.params.id); // 1. Force ID to String
    console.log(`[DELETE] Transaction ID: ${idToDelete}`);

    const db = dbManager.read();
    const initialLength = db.orders ? db.orders.length : 0;

    // 2. Filter using String Conversion
    db.orders = (db.orders || []).filter(item => String(item.id) !== idToDelete);

    // Cleanup related ledger entries
    if (db.ledger) {
      db.ledger = db.ledger.filter(l => String(l.orderId) !== idToDelete);
    }

    // 3. Check if anything was actually removed
    if ((db.orders ? db.orders.length : 0) < initialLength) {
      dbManager.write(db); // 4. FORCE SAVE TO DISK
      res.json({ success: true, message: "Deleted successfully" });
    } else {
      res.status(404).json({ success: false, message: "ID not found" });
    }
  } catch (err) {
    logError(err, 'DELETE Transaction');
    res.status(500).json({ error: 'Server failed to delete transaction' });
  }
});

// 2. DELETE NOTEBOOK ENTRY
app.delete('/api/notebook/:id', (req, res) => {
  try {
    const idToDelete = String(req.params.id); // 1. Force ID to String
    console.log(`[DELETE] Notebook ID: ${idToDelete}`);

    const db = dbManager.read();
    const initialLength = db.notebook_entries ? db.notebook_entries.length : 0;

    // 2. Filter using String Conversion
    db.notebook_entries = (db.notebook_entries || []).filter(item => String(item.id) !== idToDelete);

    // 3. Check if anything was actually removed
    if ((db.notebook_entries ? db.notebook_entries.length : 0) < initialLength) {
      dbManager.write(db); // 4. FORCE SAVE TO DISK
      res.json({ success: true, message: "Deleted successfully" });
    } else {
      res.status(404).json({ success: false, message: "ID not found" });
    }
  } catch (err) {
    logError(err, 'DELETE Notebook');
    res.status(500).json({ error: 'Server failed to delete note' });
  }
});

// 3. DELETE PURCHASE
app.delete('/api/purchases/:id', (req, res) => {
  try {
    const idToDelete = String(req.params.id); // 1. Force ID to String
    console.log(`[DELETE] Purchase ID: ${idToDelete}`);

    const db = dbManager.read();
    const initialLength = db.purchases ? db.purchases.length : 0;

    // 2. Filter using String Conversion
    db.purchases = (db.purchases || []).filter(item => String(item.id) !== idToDelete);

    // 3. Check if anything was actually removed
    if ((db.purchases ? db.purchases.length : 0) < initialLength) {
      dbManager.write(db); // 4. FORCE SAVE TO DISK
      res.json({ success: true, message: "Deleted successfully" });
    } else {
      res.status(404).json({ success: false, message: "ID not found" });
    }
  } catch (err) {
    logError(err, 'DELETE Purchase');
    res.status(500).json({ error: 'Server failed to delete purchase' });
  }
});

// 4. Delete Payment Record - Type Safe
app.delete('/api/transactions/:orderId/payments/:paymentId', (req, res) => {
  try {
    const orderId = String(req.params.orderId);
    const paymentId = String(req.params.paymentId);
    
    console.log(`[DELETE] Payment: Order ${orderId}, Payment ${paymentId}`);

    const db = dbManager.read();
    
    // Find Order (String Comparison)
    const orderIndex = (db.orders || []).findIndex(o => String(o.id) === orderId);
    
    if (orderIndex === -1) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = db.orders[orderIndex];
    
    if (order.paymentHistory) {
      const initialHistoryCount = order.paymentHistory.length;
      
      // Filter Payment History (String Comparison)
      order.paymentHistory = order.paymentHistory.filter(p => String(p.id) !== paymentId);
      
      if (order.paymentHistory.length < initialHistoryCount) {
        
        // Recalculate totals
        order.amountPaid = order.paymentHistory.reduce((sum, p) => sum + p.amount, 0);
        
        // Update Status
        if (order.amountPaid >= order.total) {
          order.status = 'completed';
        } else if (order.amountPaid > 0) {
          order.status = 'partial';
        } else {
          order.status = 'pending';
        }

        // Cleanup Ledger (String Comparison)
        if (db.ledger) {
          db.ledger = db.ledger.filter(l => String(l.paymentId) !== paymentId);
        }

        const saved = dbManager.write(db);
        if (saved) {
          return res.json({ success: true, updatedOrder: order, deletedId: paymentId });
        } else {
          throw new Error("Write to disk failed");
        }
      }
    }

    res.status(400).json({ error: 'Payment record not found or write failed' });

  } catch (err) {
    logError(err, 'DELETE Payment');
    res.status(500).json({ error: 'Server failed to delete payment' });
  }
});

app.post('/api/validate-product', (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Product name is required' });

    const data = dbManager.read();
    const products = data.products || [];
    const exists = products.some(p => p.name.toLowerCase() === name.trim().toLowerCase());

    if (exists) {
      return res.status(400).json({ error: 'Item already exists' });
    }
    res.json({ success: true });
  } catch (err) {
    logError(err, 'POST /api/validate-product');
    res.status(500).json({ error: 'Server validation failed' });
  }
});

// --- SERVER START & SUMMARY ---
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  
  // Load and summary
  const db = dbManager.read();
  const productCount = db.products?.length || 0;
  const orderCount = db.orders?.length || 0;
  const notebookCount = db.notebook_entries?.length || 0;
  
  console.log('=========================================');
  console.log(`✅ PERSISTENCE ENABLED`);
  console.log(`📂 DB File: ${DB_FILE}`);
  console.log(`📊 Loaded: ${productCount} Products, ${orderCount} Orders, ${notebookCount} Notebook Entries`);
  console.log('=========================================');
});
