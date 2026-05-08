import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore, collection, addDoc, onSnapshot, updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAW9boydXz-o0DSg7j8vb_QImiujG1HBOE",
  authDomain: "oose-451a6.firebaseapp.com",
  projectId: "oose-451a6",
  storageBucket: "oose-451a6.firebasestorage.app",
  messagingSenderId: "467017575507",
  appId: "1:467017575507:web:0550c6177bc626ee21aaa6",
  measurementId: "G-T4XV9MPDTV"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// UI Elements
const loginBtn = document.getElementById('login-btn');
const logoutBtn = document.getElementById('logout-btn');
const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');
const productForm = document.getElementById('product-form');
const inventoryBody = document.getElementById('inventory-body');
const itemSelect = document.getElementById('item-select');
const billList = document.getElementById('bill-list');
const checkoutBtn = document.getElementById('checkout-btn');
const pastBillsList = document.getElementById('past-bills-list'); // NEW UI Element

let inventoryData = [];
let currentBill = [];

// --- Auth Logic ---
loginBtn.onclick = () => signInWithPopup(auth, provider);
logoutBtn.onclick = () => signOut(auth);

onAuthStateChanged(auth, (user) => {
    if (user) {
        authContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');
        loadInventory();
        loadPastBills(); // NEW: Load history on login
    } else {
        authContainer.classList.remove('hidden');
        appContainer.classList.add('hidden');
    }
});

// --- Firestore Inventory Management ---
productForm.onsubmit = async (e) => {
    e.preventDefault();
    await addDoc(collection(db, "products"), {
        name: document.getElementById('p-name').value,
        price: parseFloat(document.getElementById('p-price').value),
        stock: parseInt(document.getElementById('p-stock').value)
    });
    productForm.reset();
};

function loadInventory() {
    onSnapshot(collection(db, "products"), (snapshot) => {
        inventoryData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        renderInventory();
    });
}

function renderInventory() {
    inventoryBody.innerHTML = "";
    itemSelect.innerHTML = "";
    inventoryData.forEach(item => {
        const row = `<tr>
            <td>${item.name}</td>
            <td>$${item.price.toFixed(2)}</td>
            <td class="${item.stock < 5 ? 'low-stock' : ''}">${item.stock}</td>
        </tr>`;
        inventoryBody.innerHTML += row;

        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = `${item.name} ($${item.price.toFixed(2)})`;
        itemSelect.appendChild(opt);
    });
}

// --- Billing Logic ---
document.getElementById('add-to-bill').onclick = () => {
    const selectedId = itemSelect.value;
    const item = inventoryData.find(i => i.id === selectedId);
    if (item && item.stock > 0) {
        currentBill.push(item);
        renderBill();
    } else {
        alert("Out of stock!");
    }
};

function renderBill() {
    billList.innerHTML = "";
    let total = 0;
    currentBill.forEach((item) => {
        total += item.price;
        billList.innerHTML += `<li>${item.name} - $${item.price.toFixed(2)}</li>`;
    });
    document.getElementById('total-amount').textContent = total.toFixed(2);
}

// --- UPDATED Checkout Logic to Save Bills ---
checkoutBtn.onclick = async () => {
    if (currentBill.length === 0) return alert("The bill is empty!");

    let total = 0;
    const purchasedItems = currentBill.map(item => {
        total += item.price;
        // Save a clean object to Firestore
        return { name: item.name, price: item.price }; 
    });

    // 1. Update Inventory Stock
    for (let item of currentBill) {
        const itemRef = doc(db, "products", item.id);
        await updateDoc(itemRef, { stock: item.stock - 1 });
    }

    // 2. Save the transaction to a new "bills" collection
    await addDoc(collection(db, "bills"), {
        items: purchasedItems,
        total: total,
        date: new Date().toISOString() // Saves current date and time
    });

    alert("Transaction Complete!");
    currentBill = [];
    renderBill();
};

// --- NEW: Load Past Bills Logic ---
function loadPastBills() {
    onSnapshot(collection(db, "bills"), (snapshot) => {
        pastBillsList.innerHTML = "";
        
        snapshot.docs.forEach(docSnap => {
            const bill = docSnap.data();
            const li = document.createElement('li');
            
            // Format the date nicely
            const dateStr = new Date(bill.date).toLocaleString();
            
            li.innerHTML = `<span><strong>Date:</strong> ${dateStr} | <strong>Total:</strong> $${bill.total.toFixed(2)}</span>`;
            
            // Create download button
            const downloadBtn = document.createElement('button');
            downloadBtn.textContent = 'Download .txt';
            downloadBtn.className = 'download-btn';
            
            // When clicked, trigger text generation
            downloadBtn.onclick = () => downloadReceiptText(bill, docSnap.id);
            
            li.appendChild(downloadBtn);
            pastBillsList.appendChild(li);
        });
    });
}

// --- NEW: Text File Generator Logic ---
function downloadReceiptText(bill, transactionId) {
    // 1. Create the text content formatting
    let receiptText = `==============================\n`;
    receiptText += `      INVENTORY PRO RECEIPT\n`;
    receiptText += `==============================\n`;
    receiptText += `Transaction ID: ${transactionId}\n`;
    receiptText += `Date: ${new Date(bill.date).toLocaleString()}\n`;
    receiptText += `------------------------------\n`;
    
    // Add each item
    bill.items.forEach(item => {
        receiptText += `${item.name} ..... $${item.price.toFixed(2)}\n`;
    });
    
    receiptText += `------------------------------\n`;
    receiptText += `TOTAL: $${bill.total.toFixed(2)}\n`;
    receiptText += `==============================\n`;
    receiptText += `Thank you!`;

    // 2. Create a "Blob" (Binary Large Object) for the text
    const blob = new Blob([receiptText], { type: "text/plain" });
    
    // 3. Create a temporary URL and trigger the download
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Receipt_${transactionId}.txt`; 
    document.body.appendChild(link);
    link.click();
    
    // 4. Clean up
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}