import React, { useState, useEffect } from 'react';
import { Package, AlertTriangle, Trash2, ArrowDownToLine, ArrowUpFromLine, Trash, DollarSign, History, Clock } from 'lucide-react';
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot } from "firebase/firestore";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";

// ==========================================
// Firebase Config ของคุณ
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyAZyh-2I-_86i8JAh-BAfy__skTXTAZOeA",
  authDomain: "inventory-new-featherrise.firebaseapp.com",
  projectId: "inventory-new-featherrise",
  storageBucket: "inventory-new-featherrise.firebasestorage.app",
  messagingSenderId: "519862097911",
  appId: "1:519862097911:web:7e4c791dd1694e495200f2"
};

// ==========================================
// การตั้งค่า Firebase Init
// ==========================================
let app, db, auth;
let currentAppId = 'default-app-id';

try {
    // รองรับทั้งการรันบนหน้าเว็บนี้ (Canvas) และนำไปรันภายนอกด้วยโปรเจกต์ของคุณเอง
    const configToUse = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : firebaseConfig;
    if (Object.keys(configToUse).length > 0) {
        app = initializeApp(configToUse);
        db = getFirestore(app);
        auth = getAuth(app);
    }
    if (typeof __app_id !== 'undefined') {
        currentAppId = __app_id;
    }
} catch (error) {
    console.error("Firebase init error:", error);
}

export default function App() {
  const [user, setUser] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // ฟอร์มเพิ่มของใหม่
  const [newItemName, setNewItemName] = useState('');
  const [buyType, setBuyType] = useState('single');
  const [singleUnit, setSingleUnit] = useState('');
  const [singlePrice, setSinglePrice] = useState('');
  const [bulkUnitName, setBulkUnitName] = useState('');
  const [itemsPerBulk, setItemsPerBulk] = useState('');
  const [bulkPrice, setBulkPrice] = useState('');
  const [subUnitName, setSubUnitName] = useState('');
  const [newItemCurrent, setNewItemCurrent] = useState('');
  const [newItemMin, setNewItemMin] = useState('');
  const [actionModal, setActionModal] = useState({ isOpen: false, item: null, type: '', amount: '' });

  // 1. จัดการ Login แบบไม่ระบุตัวตน (Anonymous) ทันทีที่เปิดแอป
  useEffect(() => {
    if (!auth) {
        setIsLoading(false);
        return; 
    }

    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          import('firebase/auth').then(({ signInWithCustomToken }) => {
              signInWithCustomToken(auth, __initial_auth_token).catch(e => console.error(e));
          });
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth Error:", error);
      }
    };

    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if(!currentUser) setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // 2. โหลดและดึงข้อมูลแบบ Real-time
  useEffect(() => {
    if (!user || !db) return;

    const inventoryRef = collection(db, 'artifacts', currentAppId, 'users', user.uid, 'inventory');
    const historyRef = collection(db, 'artifacts', currentAppId, 'users', user.uid, 'history');

    // ดึง Inventory
    const unsubInventory = onSnapshot(inventoryRef, (snapshot) => {
      const items = [];
      snapshot.forEach((doc) => items.push({ ...doc.data(), id: doc.id }));
      setInventory(items);
      setIsLoading(false);
    }, (error) => {
        console.error("Inventory Fetch Error:", error);
        setIsLoading(false);
    });

    // ดึง History
    const unsubHistory = onSnapshot(historyRef, (snapshot) => {
      const logs = [];
      snapshot.forEach((doc) => logs.push({ ...doc.data(), id: doc.id }));
      logs.sort((a, b) => new Date(b.date) - new Date(a.date));
      setHistoryLogs(logs);
    }, (error) => console.error("History Fetch Error:", error));

    return () => {
      unsubInventory();
      unsubHistory();
    };
  }, [user]);

  // ฟังก์ชันเขียนประวัติลง Firestore
  const addHistoryLog = async (itemName, actionType, amount, unit, cost = 0) => {
    if (!user || !db) return;
    const historyRef = collection(db, 'artifacts', currentAppId, 'users', user.uid, 'history');
    const newLogId = Date.now().toString();
    const logData = { date: new Date().toISOString(), itemName, actionType, amount, unit, cost };
    await setDoc(doc(historyRef, newLogId), logData);
  };

  // ฟังก์ชันเพิ่มสินค้าใหม่ลง Firestore
  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!user || !db || !newItemName || !newItemCurrent || !newItemMin) return;

    const newItemId = Date.now().toString();
    let newItem = {
      name: newItemName,
      current: parseFloat(newItemCurrent),
      min: parseFloat(newItemMin),
      buyType: buyType,
      totalWastedCost: 0,
      createdAt: new Date().toISOString()
    };

    if (buyType === 'single') {
      if (!singleUnit || !singlePrice) return;
      newItem.unit = singleUnit;
      newItem.pricePerUnit = parseFloat(singlePrice);
    } else {
      if (!bulkUnitName || !itemsPerBulk || !bulkPrice || !subUnitName) return;
      newItem.bulkUnitName = bulkUnitName;
      newItem.itemsPerBulk = parseFloat(itemsPerBulk);
      newItem.bulkPrice = parseFloat(bulkPrice);
      newItem.unit = subUnitName;
      newItem.pricePerUnit = parseFloat(bulkPrice) / parseFloat(itemsPerBulk);
    }

    try {
        const inventoryRef = collection(db, 'artifacts', currentAppId, 'users', user.uid, 'inventory');
        await setDoc(doc(inventoryRef, newItemId), newItem);
        await addHistoryLog(newItem.name, 'add_new', newItem.current, newItem.unit);

        setNewItemName(''); setNewItemCurrent(''); setNewItemMin('');
        setSingleUnit(''); setSinglePrice('');
        setBulkUnitName(''); setItemsPerBulk(''); setBulkPrice(''); setSubUnitName('');
    } catch (error) {
        console.error("Add Item Error:", error);
    }
  };

  // ลบสินค้าจาก Firestore
  const deleteItem = async (id) => {
    if (!user || !db) return;
    const itemToDelete = inventory.find(i => i.id === id);
    if(itemToDelete) {
      await addHistoryLog(itemToDelete.name, 'delete_item', itemToDelete.current, itemToDelete.unit);
      const inventoryRef = collection(db, 'artifacts', currentAppId, 'users', user.uid, 'inventory');
      await deleteDoc(doc(inventoryRef, id));
    }
  };

  // จัดการ นำเข้า/เบิกออก/ทิ้ง
  const handleActionSubmit = async (e) => {
    e.preventDefault();
    if (!user || !db) return;
    const amount = parseFloat(actionModal.amount);
    if (isNaN(amount) || amount <= 0) return;

    const targetItem = inventory.find(i => i.id === actionModal.item.id);
    if (!targetItem) return;

    let newCurrent = targetItem.current;
    let newWastedCost = targetItem.totalWastedCost || 0;
    let actionCost = 0;

    if (actionModal.type === 'in') {
      newCurrent += amount;
    } else if (actionModal.type === 'out') {
      newCurrent -= amount;
    } else if (actionModal.type === 'waste') {
      newCurrent -= amount;
      actionCost = amount * targetItem.pricePerUnit;
      newWastedCost += actionCost;
    }

    newCurrent = newCurrent >= 0 ? newCurrent : 0;

    try {
        const inventoryRef = collection(db, 'artifacts', currentAppId, 'users', user.uid, 'inventory');
        await setDoc(doc(inventoryRef, targetItem.id), { 
            ...targetItem, 
            current: newCurrent, 
            totalWastedCost: newWastedCost 
        });
        await addHistoryLog(targetItem.name, actionModal.type, amount, targetItem.unit, actionCost);
        setActionModal({ isOpen: false, item: null, type: '', amount: '' });
    } catch (error) {
         console.error("Update Action Error:", error);
    }
  };

  const openActionModal = (item, type) => setActionModal({ isOpen: true, item, type, amount: '' });
  const lowStockItems = inventory.filter(item => item.current <= item.min);
  const totalSystemWastedCost = inventory.reduce((sum, item) => sum + (item.totalWastedCost || 0), 0);
  const formatDate = (isoString) => new Date(isoString).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  if (isLoading) return <div className="min-h-screen flex items-center justify-center font-sans text-gray-500">กำลังโหลดข้อมูล...</div>;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8 font-sans relative">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header & Dashboard */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-blue-100 rounded-lg text-blue-600"><Package size={24} /></div>
              <h1 className="text-xl font-bold text-gray-800">ระบบจัดการสต็อกสินค้า (Cloud)</h1>
            </div>
            <div className="text-sm text-gray-500 font-medium">รวม {inventory.length} รายการ</div>
          </div>
          
          <div className="flex items-center justify-between bg-red-50 p-4 rounded-xl shadow-sm border border-red-100">
            <div className="flex items-center space-x-2 text-red-600"><DollarSign size={20} /><span className="font-semibold text-sm">มูลค่าของทิ้งสะสม</span></div>
            <div className="text-lg font-bold text-red-700">฿{totalSystemWastedCost.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
        </div>

        {/* ระบบแจ้งเตือน */}
        {lowStockItems.length > 0 && (
          <div className="bg-orange-50 border-l-4 border-orange-500 p-4 rounded-r-xl shadow-sm flex items-start space-x-3">
            <AlertTriangle className="text-orange-500 mt-0.5" size={20} />
            <div>
              <h3 className="font-bold text-orange-800">แจ้งเตือน: ของหมด / ใกล้หมด</h3>
              <ul className="mt-1 text-sm text-orange-700 list-disc list-inside">
                {lowStockItems.map(item => (
                  <li key={`alert-${item.id}`}>{item.name} (เหลือ {item.current} {item.unit} - จุดเตือน: {item.min} {item.unit})</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* ฟอร์มเพิ่มสินค้าใหม่ */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 border-b pb-2 flex items-center justify-between">
            <span>เพิ่มรายการใหม่</span>
            <div className="flex space-x-2 text-sm bg-gray-100 p-1 rounded-lg">
              <button type="button" onClick={() => setBuyType('single')} className={`px-3 py-1.5 rounded-md transition ${buyType === 'single' ? 'bg-white shadow-sm text-blue-600 font-medium' : 'text-gray-500 hover:text-gray-700'}`}>ซื้อเป็นหน่วยย่อย</button>
              <button type="button" onClick={() => setBuyType('bulk')} className={`px-3 py-1.5 rounded-md transition ${buyType === 'bulk' ? 'bg-white shadow-sm text-blue-600 font-medium' : 'text-gray-500 hover:text-gray-700'}`}>ซื้อเป็นหน่วยใหญ่</button>
            </div>
          </h2>

          <form onSubmit={handleAddItem} className="space-y-4">
             <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อสินค้า</label>
                <input type="text" value={newItemName} onChange={(e) => setNewItemName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
              </div>
              
              {buyType === 'single' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">หน่วยนับ (เช่น กก., ชิ้น)</label>
                    <input type="text" value={singleUnit} onChange={(e) => setSingleUnit(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ราคา/หน่วย (บาท)</label>
                    <input type="number" step="any" min="0" value={singlePrice} onChange={(e) => setSinglePrice(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
                  </div>
                </>
              )}

              {buyType === 'bulk' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อหน่วยใหญ่ (เช่น แพ็ค, ลัง)</label>
                    <input type="text" value={bulkUnitName} onChange={(e) => setBulkUnitName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ราคาต่อหน่วยใหญ่ (บาท)</label>
                    <input type="number" step="any" min="0" value={bulkPrice} onChange={(e) => setBulkPrice(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">1 {bulkUnitName || 'หน่วยใหญ่'} มีกี่หน่วยย่อย?</label>
                    <input type="number" step="any" min="0" value={itemsPerBulk} onChange={(e) => setItemsPerBulk(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">ชื่อหน่วยย่อย (เช่น กล่อง)</label>
                    <input type="text" value={subUnitName} onChange={(e) => setSubUnitName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
                  </div>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-gray-100">
              <div>
                 <label className="block text-sm font-medium text-gray-700 mb-1">มีอยู่เริ่มต้น (<span className="text-blue-600 font-bold">{buyType === 'single' ? (singleUnit || 'หน่วย') : (subUnitName || 'หน่วยย่อย')}</span>)</label>
                 <input type="number" step="any" min="0" value={newItemCurrent} onChange={(e) => setNewItemCurrent(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
              </div>
              <div>
                 <label className="block text-sm font-medium text-gray-700 mb-1">เตือนเมื่อต่ำกว่า (<span className="text-blue-600 font-bold">{buyType === 'single' ? (singleUnit || 'หน่วย') : (subUnitName || 'หน่วยย่อย')}</span>)</label>
                 <input type="number" step="any" min="0" value={newItemMin} onChange={(e) => setNewItemMin(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md focus:ring-1 focus:ring-blue-500 outline-none text-sm" required />
              </div>
              <div className="md:col-span-2 flex items-end justify-end">
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-6 rounded-md text-sm transition h-[38px]">+ บันทึกรายการ</button>
              </div>
            </div>
          </form>
        </div>

        {/* ตารางสต็อกสินค้า */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-100 text-gray-700 border-b border-gray-200">
                  <th className="p-3 font-semibold min-w-[150px]">ชื่อรายการ</th>
                  <th className="p-3 font-semibold min-w-[200px]">ข้อมูลต้นทุน</th>
                  <th className="p-3 font-semibold text-center min-w-[120px]">คงเหลือ</th>
                  <th className="p-3 font-semibold text-center min-w-[220px]">จัดการสต็อก</th>
                  <th className="p-3 font-semibold text-center">ลบ</th>
                </tr>
              </thead>
              <tbody>
                {inventory.length === 0 ? (
                  <tr><td colSpan="5" className="p-8 text-center text-gray-400">ยังไม่มีรายการสินค้า</td></tr>
                ) : (
                  inventory.map((item) => {
                    const isLowStock = item.current <= item.min;
                    return (
                      <tr key={item.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="p-3">
                          <div className="font-medium text-gray-800">{item.name}</div>
                          {isLowStock && <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-medium bg-red-100 text-red-700">ต้องสั่งเพิ่ม</span>}
                          {item.totalWastedCost > 0 && <div className="text-xs text-red-500 mt-1">สูญเสีย: ฿{item.totalWastedCost.toLocaleString()}</div>}
                        </td>
                        <td className="p-3 text-gray-600 text-xs space-y-1">
                          {item.buyType === 'bulk' ? (
                            <>
                              <div>แบบ: <span className="font-medium text-gray-800">{item.bulkUnitName}</span> (฿{item.bulkPrice.toLocaleString()})</div>
                              <div>1 {item.bulkUnitName} = {item.itemsPerBulk} {item.unit}</div>
                              <div className="text-blue-600 font-medium bg-blue-50 inline-block px-1 rounded">เฉลี่ย ฿{item.pricePerUnit.toFixed(2)}/{item.unit}</div>
                            </>
                          ) : (
                            <div className="text-blue-600 font-medium bg-blue-50 inline-block px-1 rounded">฿{item.pricePerUnit.toLocaleString()}/{item.unit}</div>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          <div className="flex flex-col items-center">
                            <span className={`font-bold text-lg ${isLowStock ? 'text-red-600' : 'text-gray-800'}`}>{item.current}</span>
                            <span className="text-gray-500">{item.unit}</span>
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center justify-center space-x-2">
                            <button onClick={() => openActionModal(item, 'in')} className="flex items-center px-2 py-1 bg-green-50 text-green-700 border border-green-200 rounded hover:bg-green-100 text-xs"><ArrowDownToLine size={14} className="mr-1" /> เข้า</button>
                            <button onClick={() => openActionModal(item, 'out')} className="flex items-center px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 text-xs"><ArrowUpFromLine size={14} className="mr-1" /> ออก</button>
                            <button onClick={() => openActionModal(item, 'waste')} className="flex items-center px-2 py-1 bg-gray-100 text-gray-700 border border-gray-300 rounded hover:bg-gray-200 text-xs"><Trash size={14} className="mr-1" /> ทิ้ง</button>
                          </div>
                        </td>
                        <td className="p-3 text-center">
                          <button onClick={() => deleteItem(item.id)} className="text-gray-400 hover:text-red-500 transition p-1"><Trash2 size={16} /></button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ประวัติการทำรายการ */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 border-b pb-2 flex items-center"><History size={20} className="mr-2 text-gray-500" /> ประวัติการเคลื่อนไหวล่าสุด</h2>
          <div className="max-h-80 overflow-y-auto pr-2">
            {historyLogs.length === 0 ? (
              <p className="text-center text-gray-400 text-sm py-4">ยังไม่มีประวัติการทำรายการ</p>
            ) : (
              <div className="space-y-3">
                {historyLogs.map(log => (
                  <div key={log.id} className="flex items-start p-3 bg-gray-50 rounded-lg border border-gray-100 text-sm">
                    <div className="mr-3 mt-0.5">
                      {log.actionType === 'in' ? <div className="p-1.5 bg-green-100 text-green-600 rounded-full"><ArrowDownToLine size={14}/></div> :
                       log.actionType === 'out' ? <div className="p-1.5 bg-blue-100 text-blue-600 rounded-full"><ArrowUpFromLine size={14}/></div> :
                       log.actionType === 'waste' ? <div className="p-1.5 bg-gray-200 text-gray-600 rounded-full"><Trash size={14}/></div> :
                       log.actionType === 'add_new' ? <div className="p-1.5 bg-purple-100 text-purple-600 rounded-full"><Package size={14}/></div> :
                       <div className="p-1.5 bg-red-100 text-red-600 rounded-full"><Trash2 size={14}/></div>
                      }
                    </div>
                    <div className="flex-1">
                      <div className="flex justify-between items-start">
                        <div className="font-medium text-gray-800">
                          {log.actionType === 'in' ? 'นำเข้า' : log.actionType === 'out' ? 'เบิกออก' : log.actionType === 'waste' ? 'ทิ้งของเสีย' : log.actionType === 'add_new' ? 'เพิ่มสินค้าระบบ' : 'ลบออกจากระบบ'}
                          <span className="mx-1 text-gray-400">•</span> {log.itemName}
                        </div>
                        <div className="text-xs text-gray-500 flex items-center"><Clock size={12} className="mr-1" /> {formatDate(log.date)}</div>
                      </div>
                      <div className="text-gray-600 mt-1">จำนวน: <span className="font-semibold">{log.amount}</span> {log.unit} {log.actionType === 'waste' && log.cost > 0 && <span className="ml-2 text-red-500 text-xs bg-red-50 px-1.5 py-0.5 rounded">มูลค่าสูญเสีย ฿{log.cost.toLocaleString()}</span>}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Modal จัดการสต็อก */}
      {actionModal.isOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-sm w-full p-6">
            <h3 className={`text-lg font-bold mb-2 flex items-center ${actionModal.type === 'in' ? 'text-green-600' : actionModal.type === 'out' ? 'text-blue-600' : 'text-gray-700'}`}>
              {actionModal.type === 'in' ? 'นำสินค้าเข้า' : actionModal.type === 'out' ? 'เบิกสินค้าออก' : 'บันทึกของทิ้ง/เสีย'}
            </h3>
            
            <div className="bg-gray-50 p-3 rounded-md mb-4 text-sm border border-gray-100">
              <p className="text-gray-700 mb-1">รายการ: <span className="font-semibold">{actionModal.item.name}</span></p>
              <p className="text-gray-600">คงเหลือ: <span className="font-semibold">{actionModal.item.current}</span> {actionModal.item.unit}</p>
            </div>

            <form onSubmit={handleActionSubmit}>
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">ระบุจำนวน (<span className="text-blue-600">{actionModal.item.unit}</span>)</label>
                <div className="relative">
                  <input type="number" step="any" min="0.01" max={actionModal.type !== 'in' ? actionModal.item.current : undefined} value={actionModal.amount} onChange={(e) => setActionModal({...actionModal, amount: e.target.value})} className="w-full p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 outline-none pr-12" autoFocus required />
                  <span className="absolute right-3 top-2.5 text-gray-500 text-sm">{actionModal.item.unit}</span>
                </div>
              </div>
              <div className="flex justify-end space-x-2 mt-6">
                <button type="button" onClick={() => setActionModal({ isOpen: false, item: null, type: '', amount: '' })} className="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md text-sm font-medium">ยกเลิก</button>
                <button type="submit" className={`px-4 py-2 text-white rounded-md text-sm font-medium ${actionModal.type === 'in' ? 'bg-green-600' : actionModal.type === 'out' ? 'bg-blue-600' : 'bg-gray-800'}`}>ยืนยัน</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}


