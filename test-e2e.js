const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const server = require('./server.js');

server.listen(0, '127.0.0.1', async () => {
  const serverPort = server.address().port;
  console.log(`E2E test web server running on port ${serverPort}`);

  const debugPort = 9228;
  const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
  const userDataDir = path.join(os.tmpdir(), `nefertum-edge-${Date.now()}`);

  const edge = spawn(edgePath, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--window-size=1440,900',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    `http://127.0.0.1:${serverPort}/`
  ]);

  const waitForDebug = async () => {
    for (let i = 0; i < 40; i++) {
      try {
        const json = await new Promise((res, rej) => {
          http.get(`http://127.0.0.1:${debugPort}/json`, r => {
            let d = '';
            r.on('data', c => d += c);
            r.on('end', () => res(JSON.parse(d)));
          }).on('error', rej);
        });
        if (json && json.length > 0) {
          const page = json.find(t => t.type === 'page' && !t.url.startsWith('chrome-extension:'));
          if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
        }
      } catch (e) {
        await new Promise(r => setTimeout(r, 200));
      }
    }
    throw new Error('Could not connect to Edge DevTools');
  };

  try {
    const wsUrl = await waitForDebug();
    const ws = new WebSocket(wsUrl);

    let msgId = 1;
    const callbacks = new Map();

    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.id && callbacks.has(msg.id)) {
        const cb = callbacks.get(msg.id);
        callbacks.delete(msg.id);
        cb(msg.result);
      }
    };

    const send = (method, params = {}) => new Promise((resolve) => {
      const id = msgId++;
      callbacks.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

    await new Promise((res) => ws.onopen = res);

    await send('Runtime.enable');
    await send('Page.enable');

    // Wait for page load
    await new Promise(r => setTimeout(r, 1200));

    const evaluate = async (expression) => {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (res && res.result) return res.result.value;
      return null;
    };

    console.log('\n--- HEADLESS BROWSER E2E TESTS (MICROSOFT EDGE) ---');

    // 1. Verify Page Title & Wordmark
    const pageTitle = await evaluate('document.title');
    console.log(`✔ Page Title: "${pageTitle}"`);
    if (!pageTitle.includes('NEFERTUM')) throw new Error('Page title missing NEFERTUM');

    const brandText = await evaluate('document.querySelector(".brand").textContent.trim()');
    console.log(`✔ Brand Wordmark: "${brandText}"`);
    if (!brandText.includes('NEFERTUM')) throw new Error('Wordmark missing NEFERTUM');

    // 2. Verify Tagline
    const heroTitle = await evaluate('document.querySelector(".hero__title").textContent.replace(/\\s+/g, " ").trim()');
    if (!/The god of fragrance,?\s*reborn/i.test(heroTitle)) throw new Error('Hero title missing tagline');

    // 3. Verify Gesso-styled Cards Fan
    const fanCardCount = await evaluate('document.querySelectorAll(".fan__card").length');
    console.log(`✔ Hero Fan Cards Rendered: ${fanCardCount}`);
    if (fanCardCount < 7) throw new Error('Fan cards less than 7');

    // 4. Verify Three Ranges Cascade Stack
    const cascadeCount = await evaluate('document.querySelectorAll(".cascade__card").length');
    console.log(`✔ Marketplace Cascade Cards Rendered: ${cascadeCount}`);
    if (cascadeCount < 6) throw new Error('Cascade cards less than 6');

    // 5. Test Vision Panel Tab Switching
    const tabClicked = await evaluate(`(() => {
      const tab = document.getElementById('tab-atelier');
      if (!tab) return false;
      tab.click();
      return true;
    })()`);
    console.log(`✔ Switched to Atelier Range Tab: ${tabClicked}`);
    await new Promise(r => setTimeout(r, 400));

    const gridFirstTitle = await evaluate('document.querySelector(".jcard__title")?.textContent');
    console.log(`✔ Atelier First Card: "${gridFirstTitle}"`);
    if (!gridFirstTitle || !gridFirstTitle.includes('Rose of Thebes')) throw new Error('Atelier range did not render Rose of Thebes');

    // 6. Test Quick Add to Bag
    const initialBadge = await evaluate('document.querySelector(".nav__cart-count").textContent');
    console.log(`✔ Initial Bag Count: ${initialBadge}`);

    await evaluate(`(() => {
      const addBtn = document.querySelector('.quick-add');
      if (addBtn) addBtn.click();
    })()`);
    await new Promise(r => setTimeout(r, 400));

    const updatedBadge = await evaluate('document.querySelector(".nav__cart-count").textContent');
    console.log(`✔ Updated Bag Count after +Bag: ${updatedBadge}`);
    if (updatedBadge !== '1') throw new Error('Cart count did not increment to 1');

    // 7. Test Opening Cart Drawer & Bangladesh Delivery
    await evaluate('document.querySelector("[data-open-cart]").click()');
    await new Promise(r => setTimeout(r, 400));

    const isDrawerOpen = await evaluate('document.querySelector(".drawer").classList.contains("is-open")');
    console.log(`✔ Scent Bag Drawer Opened: ${isDrawerOpen}`);
    if (!isDrawerOpen) throw new Error('Cart drawer did not open');

    const subtotalText = await evaluate('document.getElementById("cart-subtotal").textContent');
    console.log(`✔ Subtotal: ${subtotalText}`);
    if (!subtotalText.includes('৳')) throw new Error('Subtotal missing ৳ currency');

    // 8. Test Delivery Zone Switch (Outside Dhaka ৳150)
    await evaluate(`(() => {
      const radio = document.querySelector('input[value="outside_dhaka"]');
      if (radio) {
        radio.checked = true;
        radio.dispatchEvent(new Event('change'));
      }
    })()`);
    await new Promise(r => setTimeout(r, 300));

    const outsideDhakaDelivery = await evaluate('document.getElementById("cart-delivery").textContent');
    console.log(`✔ Outside Dhaka Delivery Fee: "${outsideDhakaDelivery}"`);
    if (!outsideDhakaDelivery.includes('150')) throw new Error('Outside Dhaka delivery fee must be ৳150');

    // 9. Test Invalid Phone Number Validation in Checkout
    await evaluate(`(() => {
      document.getElementById('cust-name').value = 'Navid Chowdhury';
      document.getElementById('cust-phone').value = '12345'; // Invalid phone
      document.getElementById('cust-city').value = 'Gulshan 2, Dhaka';
      document.getElementById('cust-address').value = 'House 14, Road 45';
      document.getElementById('checkout-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 300));

    // Confirm that order receipt was NOT displayed for invalid phone
    const orderNotPlacedWithInvalidPhone = await evaluate('!document.querySelector(".drawer").textContent.includes("ORDER CONFIRMED")');
    console.log(`✔ Invalid Phone Rejected: ${orderNotPlacedWithInvalidPhone}`);
    if (!orderNotPlacedWithInvalidPhone) throw new Error('Invalid phone should have been rejected');

    // 10. Test Valid Order Placement & Receipt Generation
    await evaluate(`(() => {
      document.getElementById('cust-phone').value = '01712345678'; // Valid BD phone
      document.getElementById('checkout-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 500));

    const receiptConfirmed = await evaluate('document.querySelector(".drawer").textContent.includes("ORDER CONFIRMED")');
    console.log(`✔ Order Receipt Confirmed in Drawer: ${receiptConfirmed}`);
    if (!receiptConfirmed) throw new Error('Order confirmation receipt was not displayed');

    const orderIdMatch = await evaluate('document.querySelector(".drawer").textContent.match(/NF-DHAKA-\\d+/)?.[0]');
    console.log(`✔ Generated Order ID: ${orderIdMatch}`);
    if (!orderIdMatch) throw new Error('Order ID NF-DHAKA-XXXX was not generated');

    // Test Continue Exploring Button
    await evaluate('document.getElementById("btn-continue-shopping")?.click()');
    await new Promise(r => setTimeout(r, 500));
    const isDrawerClosed = await evaluate('!document.querySelector(".drawer").classList.contains("is-open")');
    console.log(`✔ Scent Bag Drawer Closed via Continue Exploring: ${isDrawerClosed}`);

    // 11. Test Scent Notes Explorer Modal for Lotus Sacré (A1)
    await evaluate('openNotesModal("A1")');
    await new Promise(r => setTimeout(r, 400));

    const modalTitle = await evaluate('document.getElementById("notes-modal-content").querySelector("h3")?.textContent');
    console.log(`✔ Notes Modal Opened for: "${modalTitle}"`);
    if (!modalTitle || !modalTitle.includes('Lotus Sacré')) throw new Error('Notes modal did not show Lotus Sacré');

    const topNoteText = await evaluate('document.querySelector(".pyramid-tier--top .pyramid-tier__notes")?.textContent');
    console.log(`✔ Top Note: "${topNoteText}"`);
    if (!topNoteText || !topNoteText.includes('Blue Water Lily') || topNoteText.includes('undefined')) {
      throw new Error('Top note invalid or undefined');
    }

    // 12. Test Format Selection in Notes Modal (Switching to 10ml Decant)
    await evaluate(`(() => {
      const decantOpt = document.querySelectorAll('.modal-format-opt')[1];
      if (decantOpt) decantOpt.click();
    })()`);
    await new Promise(r => setTimeout(r, 300));

    const addBagBtnText = await evaluate('document.getElementById("modal-add-bag")?.textContent');
    console.log(`✔ Modal Add Bag Button after Decant Selection: "${addBagBtnText?.trim()}"`);
    if (!addBagBtnText || !addBagBtnText.includes('10ml') || !addBagBtnText.includes('480')) {
      throw new Error('Format selector did not update button text with 10ml decant price');
    }

    // Add decant to bag
    await evaluate('document.getElementById("modal-add-bag")?.click()');
    await new Promise(r => setTimeout(r, 400));

    const bagCountAfterDecant = await evaluate('document.querySelector(".nav__cart-count").textContent');
    console.log(`✔ Bag Count after Adding Decant: ${bagCountAfterDecant}`);
    if (bagCountAfterDecant !== '1') throw new Error('Cart count did not increment to 1 after adding decant');

    // 13. Test Collection Rail Card Notes Modal (F3 Rose of Thebes)
    await evaluate(`(() => {
      const workCard = document.querySelectorAll('.work')[2];
      if (workCard) workCard.click();
    })()`);
    await new Promise(r => setTimeout(r, 400));

    const f3Title = await evaluate('document.getElementById("notes-modal-content").querySelector("h3")?.textContent');
    const f3TopNote = await evaluate('document.querySelector(".pyramid-tier--top .pyramid-tier__notes")?.textContent');
    console.log(`✔ Collection Rail F3 Modal: "${f3Title}" with Top Note: "${f3TopNote}"`);
    if (!f3TopNote || f3TopNote.includes('undefined')) throw new Error('Collection rail F3 card opened modal with undefined notes');

    // 14. Test Escape Key Closing Modal
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await new Promise(r => setTimeout(r, 300));

    const isModalOpenAfterEsc = await evaluate('document.getElementById("notes-modal").classList.contains("is-open")');
    console.log(`✔ Modal Closed via Escape Key: ${!isModalOpenAfterEsc}`);
    if (isModalOpenAfterEsc) throw new Error('Modal did not close on Escape key');

    // 15. Test Gallery Centerpiece Flacon Click
    await evaluate('document.querySelector(".feature__media")?.click()');
    await new Promise(r => setTimeout(r, 400));

    const centerpieceModalOpen = await evaluate('document.getElementById("notes-modal").classList.contains("is-open")');
    console.log(`✔ Gallery Centerpiece Click Opened Modal: ${centerpieceModalOpen}`);
    if (!centerpieceModalOpen) throw new Error('Centerpiece flacon click did not open modal');

    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await new Promise(r => setTimeout(r, 300));

    // 16. Test Corbel Operations Dashboard Integration
    await send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/admin` });
    await new Promise(r => setTimeout(r, 1200));

    const dashboardBrand = await evaluate('document.querySelector(".brand__txt b")?.textContent');
    const dashboardTabCount = await evaluate('document.querySelectorAll(".tabs__track .tab").length');
    console.log(`✔ Operations Dashboard Mounted at /admin: Brand="${dashboardBrand}", Tabs=${dashboardTabCount}`);
    if (dashboardBrand !== 'NEFERTUM' || dashboardTabCount < 5) {
      throw new Error('Operations dashboard did not load correctly at /admin');
    }

    console.log('\n--- ALL HEADLESS BROWSER E2E TESTS PASSED 100%! ---\n');

    ws.close();
    edge.kill();
    server.close();
    process.exit(0);
  } catch (err) {
    console.error('\n❌ E2E Test Failure:', err);
    try { edge.kill(); } catch (e) {}
    try { server.close(); } catch (e) {}
    process.exit(1);
  }
});
