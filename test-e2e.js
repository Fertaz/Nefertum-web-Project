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
    '--force-prefers-reduced-motion',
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
      if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map(a => a.value || a.description).join(' ');
        if (text.includes('couldn') || text.includes('Error') || text.includes('error') || text.includes('fail')) {
          console.log('[BROWSER CONSOLE]', text);
        }
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        console.log('[BROWSER EXCEPTION]', msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text);
      }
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

    // 3. Verify Cards Fan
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

    // 5b. Test Olfactory Family Filter Pills (Woody filter on Atelier)
    await evaluate(`(() => {
      const woodyPill = document.querySelector('#vision-family-filters [data-family="Woody"]');
      if (woodyPill) woodyPill.click();
    })()`);
    await new Promise(r => setTimeout(r, 300));

    const woodyCardCount = await evaluate('document.querySelectorAll(".jcard").length');
    console.log(`✔ Filtered Atelier Range by Woody: ${woodyCardCount} cards`);
    if (woodyCardCount !== 2) throw new Error(`Expected 2 Woody fragrances in Atelier, got ${woodyCardCount}`);

    // Test Empty State and Filter Reset (Oriental filter on Expressions)
    await evaluate(`(() => {
      const exprTab = document.getElementById('tab-expressions');
      if (exprTab) exprTab.click();
      const orientalPill = document.querySelector('#vision-family-filters [data-family="Oriental"]');
      if (orientalPill) orientalPill.click();
    })()`);
    await new Promise(r => setTimeout(r, 300));

    const emptyStateText = await evaluate('document.querySelector(".empty-family-state p")?.textContent');
    console.log(`✔ Empty State Rendered: "${emptyStateText}"`);
    if (!emptyStateText || !emptyStateText.includes('Oriental')) throw new Error('Empty state not rendered for Oriental in Expressions');

    // Reset filter using the empty state button
    await evaluate('document.getElementById("btn-reset-family-filter")?.click()');
    await new Promise(r => setTimeout(r, 300));

    const restoredCardCount = await evaluate('document.querySelectorAll(".jcard").length');
    const isAllActive = await evaluate('document.querySelector(\'#vision-family-filters [data-family="all"]\')?.classList.contains("is-active")');
    console.log(`✔ Filter Reset Restored ${restoredCardCount} Cards, All Families Active: ${isAllActive}`);
    if (restoredCardCount !== 6 || !isAllActive) throw new Error('Filter reset button did not restore complete range cards');

    // 5c. Test Olfactory Note Search & Quick Accord Presets (Section 5)
    await evaluate(`(() => {
      const searchInput = document.getElementById('olfactory-search-input');
      if (searchInput) {
        searchInput.value = 'oud';
        searchInput.dispatchEvent(new Event('input'));
      }
    })()`);
    await new Promise(r => setTimeout(r, 300));
    const oudMatchesCount = await evaluate('document.querySelectorAll("#panel-grid .jcard").length');
    const matchedNoteBadge = await evaluate('document.querySelector("#panel-grid .jcard .pill--gold")?.textContent');
    console.log(`✔ Olfactory Note Search for "oud": ${oudMatchesCount} cards, Badge: "${matchedNoteBadge}"`);
    if (oudMatchesCount === 0 || !matchedNoteBadge?.toLowerCase().includes('oud')) {
      throw new Error('Olfactory note search for "oud" failed to filter or display matched badge');
    }

    // Test Quick Accord Chip Preset
    await evaluate('document.querySelector(\'.accord-chip[data-accord="Blue Lotus"]\')?.click()');
    await new Promise(r => setTimeout(r, 300));
    const lotusMatchesCount = await evaluate('document.querySelectorAll("#panel-grid .jcard").length');
    const lotusSearchVal = await evaluate('document.getElementById("olfactory-search-input")?.value');
    console.log(`✔ Quick Accord Chip [Blue Lotus] Clicked: Search Val="${lotusSearchVal}", ${lotusMatchesCount} cards`);
    if (lotusSearchVal !== 'Blue Lotus' || lotusMatchesCount === 0) {
      throw new Error('Quick accord chip failed to filter cards by Blue Lotus');
    }

    // Reset Note Search
    await evaluate('document.getElementById("btn-clear-note-search")?.click()');
    await new Promise(r => setTimeout(r, 300));
    const resetCount = await evaluate('document.querySelectorAll("#panel-grid .jcard").length');
    console.log(`✔ Clear Note Search Restored ${resetCount} cards`);
    if (resetCount < 6) throw new Error('Clear note search did not restore collection');

    // Switch back to Atelier for +Bag test
    await evaluate('document.getElementById("tab-atelier")?.click()');
    await new Promise(r => setTimeout(r, 300));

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

    // 8b. Test Predictive Delivery Zone Auto-Detection via City Input
    await evaluate(`(() => {
      const cityInput = document.getElementById('cust-city');
      cityInput.value = 'Chittagong GEC';
      cityInput.dispatchEvent(new Event('input'));
    })()`);
    await new Promise(r => setTimeout(r, 200));
    const predictedOutside = await evaluate('document.querySelector(\'input[value="outside_dhaka"]\').checked');
    console.log(`✔ Predictive Zone for Chittagong (outside_dhaka): ${predictedOutside}`);
    if (!predictedOutside) throw new Error('City input "Chittagong" did not auto-predict outside_dhaka');

    await evaluate(`(() => {
      const cityInput = document.getElementById('cust-city');
      cityInput.value = 'Gulshan, Dhaka';
      cityInput.dispatchEvent(new Event('input'));
    })()`);
    await new Promise(r => setTimeout(r, 200));
    const predictedInside = await evaluate('document.querySelector(\'input[value="inside_dhaka"]\').checked');
    console.log(`✔ Predictive Zone for Gulshan, Dhaka (inside_dhaka): ${predictedInside}`);
    if (!predictedInside) throw new Error('City input "Gulshan, Dhaka" did not auto-predict inside_dhaka');

    // 9. Test Seamless Guest Checkout (No Blocking Auth Intercept), Custom Validation, and Escape Backdrop Dismissal
    await evaluate(`(() => {
      document.querySelector('#checkout-form button[type="submit"]').click();
    })()`);
    await new Promise(r => setTimeout(r, 400));

    const isAuthModalOpenOnCheckout = await evaluate('document.getElementById("auth-modal").classList.contains("is-open")');
    console.log(`✔ Seamless Guest Checkout Allowed (No Auth Intercept): ${!isAuthModalOpenOnCheckout}`);
    if (isAuthModalOpenOnCheckout) throw new Error('Guest checkout was blocked by auth modal intercept');

    const nameFieldHighlighted = await evaluate('document.getElementById("cust-name").style.border.includes("var(--ember)")');
    console.log(`✔ Empty Required Field Highlighted: ${nameFieldHighlighted}`);
    if (!nameFieldHighlighted) throw new Error('Empty required field did not show ember border validation');

    // Test Escape key closes drawer AND removes backdrop
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await new Promise(r => setTimeout(r, 400));
    const isBackdropDismissed = await evaluate('!document.querySelector(".drawer-backdrop").classList.contains("is-open") && !document.querySelector(".drawer").classList.contains("is-open")');
    console.log(`✔ Escape Key Dismissed Drawer & Backdrop: ${isBackdropDismissed}`);
    if (!isBackdropDismissed) throw new Error('Escape key failed to dismiss drawer and backdrop');

    // Customer authenticates via Storefront Nav Auth Button
    await evaluate('document.getElementById("nav-auth-btn").click()');
    await new Promise(r => setTimeout(r, 400));

    await evaluate(`(() => {
      document.getElementById('quick-fill-customer').click();
      document.getElementById('store-login-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 700));

    const isAuthModalClosed = await evaluate('!document.getElementById("auth-modal").classList.contains("is-open")');
    const customerLoggedIn = await evaluate('document.getElementById("nav-auth-label").textContent !== "Sign In"');
    console.log(`✔ Customer Authenticated via Storefront: ${customerLoggedIn}`);
    if (!customerLoggedIn) throw new Error('Customer was not authenticated');

    // Verify cart preserved
    const bagPreserved = await evaluate('document.querySelector(".nav__cart-count").textContent === "1"');
    console.log(`✔ Cart Preserved After Login: ${bagPreserved}`);
    if (!bagPreserved) throw new Error('Cart was lost during authentication');

    // Ensure cart drawer is open for order placement
    await evaluate(`openCartDrawer()`);
    await new Promise(r => setTimeout(r, 400));

    // 10. Test Phone Validation & Order Confirmation
    await evaluate(`(() => {
      document.getElementById('cust-name').value = 'Navid Chowdhury';
      document.getElementById('cust-phone').value = '12345'; // Invalid phone
      document.getElementById('cust-city').value = 'Gulshan 2, Dhaka';
      document.getElementById('cust-address').value = 'House 14, Road 45';
      document.getElementById('checkout-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 300));

    const invalidPhoneRejected = await evaluate('!document.querySelector(".drawer").textContent.includes("ORDER CONFIRMED")');
    console.log(`✔ Invalid Phone Rejected: ${invalidPhoneRejected}`);
    if (!invalidPhoneRejected) throw new Error('Invalid phone was not rejected');

    // Valid order placement
    await evaluate(`(() => {
      document.getElementById('cust-phone').value = '01712345678';
      document.getElementById('checkout-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 700));

    const receiptConfirmed = await evaluate('document.querySelector(".drawer").textContent.includes("ORDER CONFIRMED")');
    console.log(`✔ Order Receipt Confirmed in Drawer: ${receiptConfirmed}`);
    if (!receiptConfirmed) throw new Error('Order confirmation receipt was not displayed');

    const orderIdMatch = await evaluate('document.querySelector(".drawer").textContent.match(/NF-DHAKA-\\d+/)?.[0]');
    console.log(`✔ Generated Order ID: ${orderIdMatch}`);
    if (!orderIdMatch) throw new Error('Order ID NF-DHAKA-XXXX was not generated');

    // 10b. Test Customer Account Portal & Order Concierge Chat
    await evaluate('document.getElementById("btn-view-portal-order")?.click()');
    await new Promise(r => setTimeout(r, 600));

    const isPortalOpen = await evaluate('document.getElementById("account-portal-modal").classList.contains("is-open")');
    console.log(`✔ Customer Account Portal Opened: ${isPortalOpen}`);
    if (!isPortalOpen) throw new Error('Customer portal modal did not open');

    const orderInPortal = await evaluate('document.querySelector(".portal-order-card") !== null');
    console.log(`✔ Order Displayed in Customer History: ${orderInPortal}`);
    if (!orderInPortal) throw new Error('Order was not listed in customer account history');

    // Open Order Concierge Chat from Customer Portal
    await evaluate('document.querySelector(".btn-open-order-chat")?.click()');
    await new Promise(r => setTimeout(r, 600));

    const isChatOpen = await evaluate('document.getElementById("order-chat-modal").classList.contains("is-open")');
    console.log(`✔ Order Concierge Chat Modal Opened: ${isChatOpen}`);
    if (!isChatOpen) throw new Error('Order chat modal did not open');

    // Send a customer inquiry about this order
    await evaluate(`(() => {
      document.getElementById('order-chat-input').value = 'Please provide wax seal with batch cert.';
      document.getElementById('order-chat-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 600));

    const messageSent = await evaluate('document.querySelectorAll(".chat-message-bubble").length > 0');
    console.log(`✔ Customer Message Dispatched & Rendered: ${messageSent}`);
    if (!messageSent) throw new Error('Chat message was not sent');

    // Close chat and portal
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))');
    await new Promise(r => setTimeout(r, 300));
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))');
    await new Promise(r => setTimeout(r, 300));

    // Test Continue Exploring Button (drawer closed)
    const isDrawerClosed = await evaluate('!document.querySelector(".drawer").classList.contains("is-open")');
    console.log(`✔ Scent Bag Drawer Closed: ${isDrawerClosed}`);

    // 10c. Test Storefront Customer Atelier Concierge Chat
    const isConciergeLauncherVisible = await evaluate('document.getElementById("customer-concierge-launcher")?.style.display !== "none"');
    console.log(`✔ Storefront Customer Concierge Launcher Visible for Authenticated Patron: ${isConciergeLauncherVisible}`);
    if (!isConciergeLauncherVisible) throw new Error('Customer concierge launcher was not visible');

    await evaluate('document.getElementById("customer-concierge-launcher")?.click()');
    await new Promise(r => setTimeout(r, 400));

    const isConciergePanelOpen = await evaluate('document.getElementById("customer-concierge-panel")?.style.display === "flex"');
    console.log(`✔ Customer Concierge Chat Drawer Opened: ${isConciergePanelOpen}`);
    if (!isConciergePanelOpen) throw new Error('Customer concierge chat panel failed to open');

    // Customer sends an inquiry
    await evaluate(`(() => {
      document.getElementById('customer-concierge-input').value = 'Inquiring about Cambodian oud batch certificate.';
      document.getElementById('customer-concierge-form').dispatchEvent(new Event('submit'));
    })()`);
    await new Promise(r => setTimeout(r, 700));

    const customerMsgRendered = await evaluate('document.querySelector("#customer-concierge-msgs")?.textContent.includes("Cambodian oud")');
    console.log(`✔ Storefront Concierge Message Dispatched & Rendered: ${customerMsgRendered}`);
    if (!customerMsgRendered) throw new Error('Concierge message was not rendered in drawer');

    // Close concierge panel
    await evaluate('document.getElementById("customer-concierge-close")?.click()');
    await new Promise(r => setTimeout(r, 300));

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

    const modalFamily = await evaluate('document.querySelector(".modal-family-badge")?.textContent');
    console.log(`✔ Modal Olfactory Family: "${modalFamily}"`);
    if (!modalFamily || !modalFamily.includes('Floral')) throw new Error('Modal family badge missing or incorrect');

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

    // Dynamic stock availability verification
    const stockStatusText = await evaluate('document.getElementById("modal-stock-status")?.textContent');
    console.log(`✔ Dynamic Availability Status updated: "${stockStatusText?.trim()}"`);
    if (!stockStatusText || !stockStatusText.includes('Hand-Decanted')) {
      throw new Error('Stock status did not update dynamically to Hand-Decanted for 10ml format');
    }

    // Quantity selector verification
    await evaluate('document.getElementById("modal-qty-plus")?.click()');
    await new Promise(r => setTimeout(r, 200));
    const qtyAfterPlus = await evaluate('document.getElementById("modal-qty-val")?.textContent');
    const btnTextAfterPlus = await evaluate('document.getElementById("modal-add-bag")?.textContent');
    console.log(`✔ Modal Quantity Selector [+]: Qty=${qtyAfterPlus}, Button="${btnTextAfterPlus?.trim()}"`);
    if (qtyAfterPlus !== '2' || !btnTextAfterPlus.includes('2x') || !btnTextAfterPlus.includes('960')) {
      throw new Error('Quantity plus adjuster did not update quantity value or price');
    }

    await evaluate('document.getElementById("modal-qty-minus")?.click()');
    await new Promise(r => setTimeout(r, 200));
    const qtyAfterMinus = await evaluate('document.getElementById("modal-qty-val")?.textContent');
    if (qtyAfterMinus !== '1') throw new Error('Quantity minus adjuster failed');

    // Test "Buy Now" button: adds item to cart and immediately reveals cart drawer
    await evaluate('document.getElementById("modal-buy-now")?.click()');
    await new Promise(r => setTimeout(r, 400));
    const isDrawerOpenAfterBuyNow = await evaluate('document.querySelector(".drawer").classList.contains("is-open")');
    console.log(`✔ Buy Now Button directly opened cart drawer: ${isDrawerOpenAfterBuyNow}`);
    if (!isDrawerOpenAfterBuyNow) throw new Error('Buy Now button did not open cart drawer');

    // Close drawer
    await evaluate('document.querySelector("[data-close-cart]").click()');
    await new Promise(r => setTimeout(r, 300));

    // Test Combo Offers Exploration & Builder
    await evaluate('document.getElementById("btn-curate-duo")?.click()');
    await new Promise(r => setTimeout(r, 400));
    const isComboModalOpen = await evaluate('document.getElementById("combo-modal")?.classList.contains("is-open")');
    const comboSavings = await evaluate('document.getElementById("combo-savings-text")?.textContent');
    console.log(`✔ Combo Builder Modal Opened: ${isComboModalOpen}, Duo Savings: ${comboSavings}`);
    if (!isComboModalOpen || !comboSavings.includes('400')) throw new Error('Combo builder modal failed to open or calculate ৳400 savings');

    const hasDualFlacons = await evaluate('document.getElementById("combo-preview-img-1") !== null && document.getElementById("combo-preview-img-2") !== null');
    const harmonyText = await evaluate('document.getElementById("combo-harmony-text")?.textContent');
    console.log(`✔ The Collector's Duet Visual Preview Rendered: ${hasDualFlacons}, Harmony: "${harmonyText.trim()}"`);
    if (!hasDualFlacons || !harmonyText.includes('Harmonious Layering')) throw new Error("Collector's Duet visual preview or harmony text missing");

    // Add Combo to bag
    await evaluate('document.getElementById("btn-add-combo-bag")?.click()');
    await new Promise(r => setTimeout(r, 400));

    // Open cart drawer to verify combo item & bundle discount row
    await evaluate('document.querySelector("[data-open-cart]").click()');
    await new Promise(r => setTimeout(r, 300));
    const isDiscountRowVisible = await evaluate('document.getElementById("cart-discount-row")?.style.display !== "none"');
    const discountText = await evaluate('document.getElementById("cart-discounts")?.textContent');
    console.log(`✔ Scent Bag Breakdown: Bundle Savings Row Visible: ${isDiscountRowVisible}, Discount: "${discountText}"`);
    if (!isDiscountRowVisible || !discountText.includes('400')) throw new Error('Cart discount breakdown row missing or incorrect');

    // Close cart drawer
    await evaluate('document.querySelector("[data-close-cart]").click()');
    await new Promise(r => setTimeout(r, 300));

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

    // 15b. Verify Section 11 The Scent Sizes
    const sizesHeading = await evaluate('document.querySelector(".membership .title").textContent.trim()');
    console.log(`✔ Scent Sizes Section Heading: "${sizesHeading}"`);
    if (!sizesHeading.includes('The Scent Sizes')) throw new Error('Section 11 heading is not The Scent Sizes');

    const sizeCardsCount = await evaluate('document.querySelectorAll(".membership .plan").length');
    console.log(`✔ Scent Size Cards Rendered: ${sizeCardsCount}`);
    if (sizeCardsCount !== 3) throw new Error(`Expected 3 size cards, got ${sizeCardsCount}`);

    const size30mlPopular = await evaluate('document.querySelector(".membership .plan--popular")?.dataset.size');
    console.log(`✔ 30ml Flacon Marked Popular: ${size30mlPopular === '30ml'}`);
    if (size30mlPopular !== '30ml') throw new Error('30ml flacon is not marked popular');

    const hasMoSubscription = await evaluate('document.querySelector(".membership").textContent.includes("/mo")');
    console.log(`✔ Subscription /mo completely removed: ${!hasMoSubscription}`);
    if (hasMoSubscription) throw new Error('/mo subscription text found in membership section');

    // Test clicking size card button (Explore 30ml)
    await evaluate('document.querySelector(".btn-select-size[data-size=\\"30ml\\"]")?.click()');
    await new Promise(r => setTimeout(r, 600));

    // Close notes modal if opened by size selector
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await new Promise(r => setTimeout(r, 300));

    // Test clicking 15ml size card button
    await evaluate('document.querySelector(".btn-select-size[data-size=\\"15ml\\"]")?.click()');
    await new Promise(r => setTimeout(r, 600));
    const is15mlModalOpen = await evaluate('document.getElementById("notes-modal")?.classList.contains("is-open")');
    console.log(`✔ 15ml Flacon Click Triggered Modal: ${is15mlModalOpen}`);
    if (!is15mlModalOpen) throw new Error('15ml flacon click did not open modal');
    await evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    await new Promise(r => setTimeout(r, 300));

    // 15c. Test Atelier In-House Custom Formulation Form Submission
    await evaluate('document.querySelector("[data-open-atelier]").click()');
    await new Promise(r => setTimeout(r, 400));

    const isAtelierOpen = await evaluate('document.getElementById("atelier-modal").classList.contains("is-open")');
    console.log(`✔ Atelier Modal Opened: ${isAtelierOpen}`);
    if (!isAtelierOpen) throw new Error('Atelier custom modal did not open');

    // Fill form and submit
    await evaluate(`(() => {
      document.getElementById('atelier-name').value = 'Zarin Tasnim';
      document.getElementById('atelier-phone').value = '+880 1712-345678';
      document.getElementById('atelier-email').value = 'zarin.tasnim@dhaka.com';
      document.getElementById('atelier-notes-pref').value = 'Adore: Cambodian oud, iris, bergamot';
      document.getElementById('atelier-inscription').value = 'Z. TASNIM 2026';
      const form = document.getElementById('atelier-form');
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    })()`);
    await new Promise(r => setTimeout(r, 500));

    const isAtelierClosed = await evaluate('!document.getElementById("atelier-modal").classList.contains("is-open")');
    const storedBriefsCount = await evaluate('JSON.parse(localStorage.getItem("nefertum:atelier_briefs") || "[]").length');
    console.log(`✔ Atelier Custom Brief Submitted Successfully! Modal Closed: ${isAtelierClosed}, Stored Briefs: ${storedBriefsCount}`);
    if (!isAtelierClosed || storedBriefsCount < 1) throw new Error('Atelier brief submission failed');

    // 16. Test Operations Dashboard Staff Auth Overlay & Role Permissions
    await send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/admin` });
    await new Promise(r => setTimeout(r, 1200));

    // 16a. Verify Staff Auth Overlay Displayed for unauthenticated/customer visits
    const isStaffOverlayShown = await evaluate('document.getElementById("admin-auth-overlay")?.style.display !== "none"');
    console.log(`✔ Staff Auth Overlay Displayed at /admin: ${isStaffOverlayShown}`);

    // Worker signs in using quick-login-worker button
    await evaluate('document.getElementById("quick-login-worker")?.click()');
    await evaluate('document.getElementById("admin-login-form").dispatchEvent(new Event("submit"))');
    await new Promise(r => setTimeout(r, 800));

    const isOverlayDismissedWorker = await evaluate('document.getElementById("admin-auth-overlay")?.style.display === "none"');
    console.log(`✔ Worker Successfully Logged In & Overlay Dismissed: ${isOverlayDismissedWorker}`);

    // Verify Worker permissions: Settings dock icon/route is hidden for worker
    const isSettingsHiddenForWorker = await evaluate('document.querySelector(".dock__btn[data-route=\\"settings\\"]")?.style.display === "none"');
    console.log(`✔ Worker Restricted from Settings: ${isSettingsHiddenForWorker}`);
    if (!isSettingsHiddenForWorker) throw new Error('Worker was not restricted from settings');

    // Verify Worker sees synchronized storefront order
    const workerOrderFound = await evaluate(`(() => {
      if (!window.$ || !window.$.orders) return false;
      return window.$.orders.some(o => o.customerName === 'Navid Chowdhury' || o.address?.includes('01712-345678') || o.address?.includes('Gulshan'));
    })()`);
    console.log(`✔ Worker Views Synchronized Storefront Order: ${workerOrderFound}`);
    if (!workerOrderFound) throw new Error('Order placed in storefront was not synced to operations window.$.orders');

    // Verify cross-tab synchronization of Atelier brief into Kanban board
    const syncedBriefFound = await evaluate(`(() => {
      if (!window.$ || !window.$.boards || !window.$.boards[0]) return false;
      const enquiryCol = window.$.boards[0].cols[0];
      return enquiryCol && enquiryCol.cards.some(c => c.title?.includes('Zarin Tasnim') || c.desc?.includes('01712-345678'));
    })()`);
    console.log(`✔ Atelier In-House Custom Brief Synchronized into Operations Kanban Board: ${syncedBriefFound}`);
    if (!syncedBriefFound) throw new Error('Atelier brief submitted in storefront was not synced to Operations Kanban board');

    // 16b. Verify Complete Absence of Small White Chat Box from Operations Dashboard
    const isOldStaffChatGone = await evaluate('!document.getElementById("staff-chat-float-btn") && !document.getElementById("staff-chat-panel")');
    console.log(`✔ Small White Staff Chat Box Completely Absent from Operations Dashboard: ${isOldStaffChatGone}`);
    if (!isOldStaffChatGone) throw new Error('Old staff-chat-panel or staff-chat-float-btn still present in admin.html');

    // 16c. Test Native Big Messages Dashboard View (/admin#/messages)
    await evaluate(`(() => {
      const tab = document.querySelector('.tab[data-route="messages"]');
      if (tab) tab.click();
      else location.hash = '#/messages';
    })()`);
    await new Promise(r => setTimeout(r, 1500));

    const debugInfo = await evaluate(`(() => {
      const v = document.querySelector('.view[data-view="messages"]');
      return {
        hash: location.hash,
        route: document.documentElement.dataset.route,
        messagesHidden: v?.hidden,
        innerHTML: v?.innerHTML ? v.innerHTML.slice(0, 60) : 'EMPTY',
        activeView: Array.from(document.querySelectorAll('.view')).find(v => !v.hidden)?.dataset.view
      };
    })()`);
    console.log('DEBUG INFO:', debugInfo);

    const isBigMessagesViewActive = await evaluate('document.querySelector(".view[data-view=\\"messages\\"]")?.hidden === false');
    console.log(`✔ Big Native Messages Dashboard View Active: ${isBigMessagesViewActive}`);
    if (!isBigMessagesViewActive) throw new Error('Big native messages view is not active');

    // Verify threads are populated in big messages view
    const bigThreadCount = await evaluate('document.querySelectorAll(".msg-row").length');
    console.log(`✔ Big Messages View Loaded Customer Threads: ${bigThreadCount}`);
    if (bigThreadCount === 0) throw new Error('No customer threads found in big messages view');

    // Select customer thread and reply using native composer
    await evaluate(`(() => {
      const custBtn = document.querySelector('[data-open="th-usr_cust_1"]') || 
                      Array.from(document.querySelectorAll('.msg-row')).find(r => r.textContent.includes('Navid') || r.textContent.includes('01712-345678'))?.querySelector('.msg-row__open') ||
                      document.querySelector('.msg-row__open');
      if (custBtn) custBtn.click();
      else if (window.__openThread) window.__openThread('th-usr_cust_1');
    })()`);
    await new Promise(r => setTimeout(r, 600));

    // Type reply into native #msg-input and submit
    await evaluate(`(() => {
      const input = document.getElementById('msg-input');
      if (input) {
        input.value = 'Our master perfumer compounds each flacon with a signed certificate.';
        const form = document.querySelector('.msg-compose');
        if (form) form.dispatchEvent(new Event('submit'));
      }
    })()`);
    await new Promise(r => setTimeout(r, 1000));

    const replyInBigLog = await evaluate('document.querySelector(".msg-log")?.textContent.includes("signed certificate")');
    console.log(`✔ Staff Reply Dispatched via Big Messages View: ${replyInBigLog}`);
    if (!replyInBigLog) throw new Error('Staff reply was not rendered in big messages log');

    // 16d. Return to Storefront & Verify Bidirectional Live Sync of Staff Reply
    await send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/` });
    await new Promise(r => setTimeout(r, 1200));

    // Restore customer session in browser so storefront chat fetches customer messages
    await evaluate(`(async () => {
      await fetch('/api/auth/logout', { method: 'POST' });
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'customer@nefertum.com.bd', password: 'Customer@2026' })
      });
      const data = await res.json();
      if (window.STATE) {
        window.STATE.currentUser = data.user;
        if (window.__updateConciergeChatUI) window.__updateConciergeChatUI();
      }
    })()`);
    await new Promise(r => setTimeout(r, 600));

    // Open Customer Concierge Drawer
    await evaluate('document.getElementById("customer-concierge-launcher")?.click()');
    await new Promise(r => setTimeout(r, 600));

    const replyReceivedOnStorefront = await evaluate('document.querySelector("#customer-concierge-msgs")?.textContent.includes("signed certificate")');
    console.log(`✔ Customer Storefront Received Staff Reply Live: ${replyReceivedOnStorefront}`);
    if (!replyReceivedOnStorefront) throw new Error('Staff reply was not received on storefront concierge chat');

    // Close storefront concierge drawer
    await evaluate('document.getElementById("customer-concierge-close")?.click()');
    await new Promise(r => setTimeout(r, 300));

    // 16e. Admin Sign In and Absence of Planning & Billing
    // Return to /admin to trigger Admin sign in
    await send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/admin` });
    await new Promise(r => setTimeout(r, 1200));

    await evaluate('document.getElementById("quick-login-admin")?.click()');
    await evaluate('document.getElementById("admin-login-form").dispatchEvent(new Event("submit"))');
    await new Promise(r => setTimeout(r, 800));

    const isAdminLoggedIn = await evaluate('document.getElementById("admin-auth-overlay")?.style.display === "none"');
    console.log(`✔ Admin Successfully Authenticated: ${isAdminLoggedIn}`);

    // Verify Planning dock button is completely absent
    const planningDockAbsent = await evaluate('document.querySelector(".dock__btn[data-view=\\"workspace\\"]") === null && document.querySelector(".dock__btn[data-route=\\"workspace\\"]") === null');
    console.log(`✔ Planning (Workspace) Dock Button Completely Absent: ${planningDockAbsent}`);
    if (!planningDockAbsent) throw new Error('Planning dock button was found in admin DOM');

    // Verify Billing / Upgrade dock button is completely absent
    const billingDockAbsent = await evaluate('document.querySelector(".dock__upgrade") === null && document.querySelector("a[href*=\\"settings/plan\\"]") === null');
    console.log(`✔ Billing (Upgrade) Dock Button Completely Absent: ${billingDockAbsent}`);
    if (!billingDockAbsent) throw new Error('Billing upgrade dock button was found in admin DOM');

    // 17. Decantre Feature Integration E2E Suite (All 8 Pillars)
    // 17a. Verify Admin Operations Dock (Live Orders Invoice ↗, Promo Coupon Ledger, Review Moderation)
    await new Promise(r => setTimeout(r, 600));
    const adminOpsVisible = await evaluate('(() => { const d = document.getElementById("atelier-ops-dock"); const c = document.getElementById("admin-coupon-manager"); return Boolean(d && !d.hidden && c && !c.hidden && c.textContent.includes("DECANT8") && document.querySelectorAll(".ops-invoice-link").length > 0); })()');
    console.log(`✔ Admin Operations Dock (Invoice ↗, DECANT8 Coupon Ledger, Review Feed): ${adminOpsVisible}`);
    if (!adminOpsVisible) throw new Error('Admin operations dock failed to render live invoices and DECANT8 coupon ledger');

    // 17b. Navigate to Storefront & Verify Hallmark Light Default Lock + Promo Ribbon
    await send('Page.navigate', { url: `http://127.0.0.1:${serverPort}/` });
    await new Promise(r => setTimeout(r, 1200));

    const hallmarkLightLocked = await evaluate('document.documentElement.dataset.theme !== "dark" && document.getElementById("theme-btn") === null');
    console.log(`✔ Storefront Hallmark Atelier Light Default Theme Locked: ${hallmarkLightLocked}`);
    if (!hallmarkLightLocked) throw new Error('Storefront theme lock violated');

    const promoRibbonWorks = await evaluate('(async () => { const r = document.getElementById("promo-ribbon"); const visBefore = r && getComputedStyle(r).display !== "none" && r.textContent.includes("DECANT8"); document.getElementById("btn-copy-promo")?.click(); await new Promise(res => setTimeout(res, 80)); document.getElementById("btn-dismiss-promo")?.click(); const hiddenAfter = r && getComputedStyle(r).display === "none" && document.getElementById("coupon-code-input")?.value === "DECANT8"; return Boolean(visBefore && hiddenAfter); })()');
    console.log(`✔ Promo Ribbon (DECANT8) Copy & Dismiss Verified: ${promoRibbonWorks}`);
    if (!promoRibbonWorks) throw new Error('Promo ribbon failed visibility/dismiss check');

    // 17c. Instant Global Search Modal (Ctrl+K)
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }))');
    await new Promise(r => setTimeout(r, 300));
    const searchResultsOk = await evaluate('(() => { const m = document.getElementById("modal-search"); const inp = document.getElementById("global-search-input"); if (!m?.classList.contains("is-open") || !inp) return false; inp.value = "Khamrah"; inp.dispatchEvent(new Event("input")); const hits = document.querySelectorAll("#global-search-results .search-hit"); const ok = hits.length >= 1 && m.textContent.includes("Lattafa Khamrah"); window.closeGlobalSearchModal(); return ok; })()');
    console.log(`✔ Ctrl+K Instant Global Search Live Filtering ("Khamrah"): ${searchResultsOk}`);
    if (!searchResultsOk) throw new Error('Ctrl+K instant search failed');

    // 17d. 4th Range Tab (#tab-vault), Multi-Axis Discovery & A-Z Brand Directory (#modal-brands)
    await evaluate('document.getElementById("tab-vault")?.click()');
    await new Promise(r => setTimeout(r, 250));
    const vaultCheck = await evaluate('({ count: document.querySelectorAll("#panel-grid .jcard").length, hasSale: document.querySelectorAll("#panel-grid .badge-sale").length > 0, hasCompare: document.querySelectorAll("#panel-grid .price-compare").length > 0 })');
    console.log(`✔ Decant Vault & Houses Tab: ${vaultCheck.count} SKUs, Sale Badge: ${vaultCheck.hasSale}, Strike-through: ${vaultCheck.hasCompare}`);
    if (vaultCheck.count !== 10 || !vaultCheck.hasSale || !vaultCheck.hasCompare) {
      throw new Error('Decant Vault tab failed to render 10 SKUs with sale badges and compare-at pricing');
    }

    await evaluate('document.querySelector(\'#vision-gender-filters [data-gender="For Him"]\')?.click()');
    await new Promise(r => setTimeout(r, 150));
    const menFilteredCount = await evaluate('document.querySelectorAll("#panel-grid .jcard").length');
    console.log(`✔ Multi-Axis Gender Filter [For Him] Applied: ${menFilteredCount} SKUs`);
    if (menFilteredCount <= 0 || menFilteredCount >= 10) throw new Error('Gender filter did not narrow Vault SKUs');
    await evaluate('document.querySelector(\'#vision-gender-filters [data-gender="all"]\')?.click()');

    await evaluate('document.getElementById("btn-open-brands")?.click()');
    await new Promise(r => setTimeout(r, 250));
    const brandFilterOk = await evaluate('(() => { const m = document.getElementById("modal-brands"); if (!m?.classList.contains("is-open")) return false; const card = m.querySelector(\'.brand-house-card[data-house-name="Lattafa"]\'); if (!card) return false; card.click(); const chip = document.getElementById("active-house-chip"); const filtered = document.querySelectorAll("#panel-grid .jcard").length === 1 && chip && chip.style.display !== "none"; chip?.click(); const restored = document.querySelectorAll("#panel-grid .jcard").length === 10; return Boolean(filtered && restored); })()');
    console.log(`✔ A-Z Brand Directory House Filter ("Lattafa") & Chip Reset: ${brandFilterOk}`);
    if (!brandFilterOk) throw new Error('Brand directory house filter failed');

    // 17e. Persistent Scent Wardrobe Across Page Reload
    await evaluate('window.STATE.wardrobe.clear(); window.toggleWardrobeItem("V1")');
    const wardrobeBeforeReload = await evaluate('document.getElementById("nav-wardrobe-count")?.textContent.trim()');
    await send('Page.reload', { ignoreCache: false });
    await new Promise(r => setTimeout(r, 1200));
    const wardrobeAfterReload = await evaluate('document.getElementById("nav-wardrobe-count")?.textContent.trim()');
    console.log(`✔ Persistent Scent Wardrobe Across Reload: before=${wardrobeBeforeReload}, after=${wardrobeAfterReload}`);
    if (wardrobeBeforeReload !== '1' || wardrobeAfterReload !== '1') {
      throw new Error('Scent Wardrobe did not persist across reload');
    }

    await evaluate('document.getElementById("nav-wardrobe-btn")?.click()');
    await new Promise(r => setTimeout(r, 250));
    const wardrobeMoveOk = await evaluate('(() => { const dr = document.getElementById("wardrobe-drawer"); if (!dr?.classList.contains("is-open")) return false; const sel = dr.querySelector(".wardrobe-format-select"); if (sel) { sel.value = "decant8"; sel.dispatchEvent(new Event("change")); } dr.querySelector(".btn-wardrobe-add-one")?.click(); window.closeWardrobeDrawer(); return window.STATE.cart.some(i => i.id === "V1"); })()');
    console.log(`✔ Scent Wardrobe 8ml Format Select & Move to Scent Bag: ${wardrobeMoveOk}`);
    if (!wardrobeMoveOk) throw new Error('Scent Wardrobe move to bag failed');

    // 17f. 7-Step Decant Ladder & Live 5-Star Patron Review Submission in Notes Modal
    await evaluate('window.STATE.cart = []; window.openNotesModal("V5")');
    await new Promise(r => setTimeout(r, 500));
    const ladderCount = await evaluate('document.querySelectorAll("#notes-modal .modal-format-opt").length');
    console.log(`✔ Notes Modal 7-Step Decant Size Ladder Options: ${ladderCount}`);
    if (ladderCount !== 7) throw new Error(`Expected 7 format options in Notes modal, found ${ladderCount}`);

    const uniqueRevTitle = `Sublime Gulshan Sillage ${Date.now().toString().slice(-4)}`;
    await evaluate(`(() => {
      const form = document.getElementById('product-review-form');
      const nameEl = document.getElementById('review-author-name');
      const titleEl = document.getElementById('review-title-input');
      const bodyEl = document.getElementById('review-body-input');
      if (nameEl) nameEl.value = 'Tariq Rahman';
      if (titleEl) titleEl.value = ${JSON.stringify(uniqueRevTitle)};
      if (bodyEl) bodyEl.value = 'Crystal-clear spiced lavender opening and 12h projection in Dhaka.';
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`);
    await new Promise(r => setTimeout(r, 700));
    const liveReviewRendered = await evaluate(`Boolean(document.querySelector(".reviews-histogram") && document.getElementById("modal-reviews-list")?.textContent.includes(${JSON.stringify(uniqueRevTitle)}))`);
    console.log(`✔ Live 5-Star Histogram & Patron Review Published: ${liveReviewRendered}`);
    if (!liveReviewRendered) throw new Error('Patron review submission did not update modal review list');

    // Select 10ml decant x3 (3 * 1350 = 4050 >= 3499) and click Buy Now
    await evaluate(`(() => {
      const decantOpt = document.querySelectorAll('#notes-modal .modal-format-opt')[1];
      decantOpt?.click();
      document.getElementById('modal-qty-plus')?.click();
      document.getElementById('modal-qty-plus')?.click();
      document.getElementById('modal-buy-now')?.click();
    })()`);
    await new Promise(r => setTimeout(r, 400));

    // 17g. Checkout with DECANT8 Coupon + bKash TrxID + Complimentary Gift Wrap -> Receipt Invoice & Public Order Tracker
    await evaluate(`(() => {
      const cpnIn = document.getElementById('coupon-code-input');
      if (cpnIn) cpnIn.value = 'DECANT8';
      document.getElementById('btn-apply-coupon')?.click();
    })()`);
    await new Promise(r => setTimeout(r, 500));

    const couponAppliedInCart = await evaluate('document.getElementById("cart-coupon-row")?.style.display === "flex" && document.getElementById("cart-coupon-discount")?.textContent.includes("324")');
    console.log(`✔ Checkout DECANT8 Coupon Applied (-৳324): ${couponAppliedInCart}`);
    if (!couponAppliedInCart) throw new Error('DECANT8 coupon row did not activate in Scent Bag');

    await evaluate(`(() => {
      const giftCb = document.getElementById('cust-gift-wrap');
      if (giftCb && !giftCb.checked) {
        giftCb.checked = true;
        giftCb.dispatchEvent(new Event('change'));
      }
      const giftNote = document.getElementById('cust-gift-note');
      if (giftNote) {
        giftNote.value = 'Happy Anniversary';
        giftNote.dispatchEvent(new Event('input'));
      }
      const bkashRadio = document.querySelector('input[name="payment_method"][value="bkash"]');
      if (bkashRadio) {
        bkashRadio.checked = true;
        bkashRadio.dispatchEvent(new Event('change'));
      }
      document.getElementById('cust-name').value = 'Tariq Rahman';
      document.getElementById('cust-phone').value = '01712345678';
      document.getElementById('cust-city').value = 'Gulshan, Dhaka';
      document.getElementById('cust-address').value = 'House 19, Road 71, Gulshan 2';
      document.getElementById('payment-sender-phone').value = '01712345678';
      document.getElementById('payment-trx-id').value = 'BK778899ZX';
      document.getElementById('checkout-form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`);
    await new Promise(r => setTimeout(r, 900));

    const e2eReceiptInfo = await evaluate(`({
      orderId: document.getElementById('receipt-order-id')?.textContent.trim() || '',
      hasInvoiceBtn: Boolean(document.getElementById('btn-print-order-invoice')?.getAttribute('href')?.includes('/invoice')),
      hasTrx: document.querySelector('.drawer')?.textContent.includes('BK778899ZX'),
      hasGift: document.querySelector('.drawer')?.textContent.includes('Complimentary (৳0)')
    })`);
    console.log(`✔ Order Receipt (${e2eReceiptInfo.orderId}) with Invoice Link, TrxID & Gift Wrap: ${JSON.stringify(e2eReceiptInfo)}`);
    if (!e2eReceiptInfo.orderId.startsWith('NF-DHAKA-') || !e2eReceiptInfo.hasInvoiceBtn || !e2eReceiptInfo.hasTrx || !e2eReceiptInfo.hasGift) {
      throw new Error('Order receipt missing expected invoice link, TrxID, or complimentary gift wrap summary');
    }

    await evaluate('window.closeCartDrawer()');
    await new Promise(r => setTimeout(r, 300));

    // Public Order Tracker Lookup
    await evaluate('document.getElementById("nav-track-btn")?.click()');
    await new Promise(r => setTimeout(r, 250));
    await evaluate(`(() => {
      document.getElementById('track-order-id').value = ${JSON.stringify(e2eReceiptInfo.orderId)};
      document.getElementById('track-order-phone').value = '01712345678';
      document.getElementById('order-track-form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`);
    await new Promise(r => setTimeout(r, 600));

    const trackerVerified = await evaluate(`(() => {
      const resEl = document.getElementById('track-order-result');
      const doneStages = resEl ? resEl.querySelectorAll('.track-stage.is-done').length : 0;
      return Boolean(
        resEl &&
        resEl.style.display === 'block' &&
        resEl.querySelectorAll('.track-stage').length === 4 &&
        doneStages === 2 &&
        resEl.textContent.includes('BK778899ZX') &&
        resEl.textContent.includes('DECANT8') &&
        document.getElementById('btn-track-print-invoice')?.getAttribute('href')?.includes('/invoice')
      );
    })()`);
    console.log(`✔ Public Order Tracker Lookup (2/4 Stages Done on Paid bKash Order) & Printable Invoice Link Verified: ${trackerVerified}`);
    if (!trackerVerified) throw new Error('Public Order Tracker failed to render 2/4 paid stages, TrxID, DECANT8, or invoice link');

    await evaluate('window.closeOrderTrackModal()');
    await new Promise(r => setTimeout(r, 200));

    // 17h. E2E Regressions: Client/Server Coupon Cap & Delivery Math, Wardrobe Format Reload Persistence & 360x800 Mobile Layout
    const cartMathAgreement = await evaluate(`(async () => {
      window.STATE.cart = [];
      window.STATE.deliveryZone = 'inside_dhaka';
      window.STATE.deliveryFee = 80;
      window.addToCart({ id: 'A7', name: 'Baccarat Rouge 540 Extrait', format: '70ml Flacon', price: 38500, qty: 2, range: 'Curated' });
      window.openCartDrawer();
      const cpnIn = document.getElementById('coupon-code-input');
      if (cpnIn) cpnIn.value = 'DECANT8';
      document.getElementById('btn-apply-coupon')?.click();
      await new Promise(r => setTimeout(r, 350));
      const cappedDisc = document.getElementById('cart-coupon-discount')?.textContent.trim();

      // Switch to 5070 bag + NEFERTUM10 (-507 => 4563 < 5000 => +80 delivery = 4643)
      window.STATE.cart = [];
      window.STATE.appliedCoupon = null;
      window.addToCart({ id: 'B2', name: 'Gulshan Private Formulation', format: '50ml Flacon', price: 4800, qty: 1, range: 'Atelier' });
      window.addToCart({ id: 'A1', name: 'Lotus Sacré', format: '5ml Pocket Decant', price: 270, qty: 1, range: 'Expressions' });
      if (cpnIn) cpnIn.value = 'NEFERTUM10';
      document.getElementById('btn-apply-coupon')?.click();
      await new Promise(r => setTimeout(r, 350));
      const delivTxt = document.getElementById('cart-delivery')?.textContent.trim() || '';
      const totalTxt = document.getElementById('cart-total')?.textContent.trim() || '';
      window.closeCartDrawer();
      return { cappedDisc, delivTxt, totalTxt };
    })()`);
    console.log(`✔ Client/Server Coupon Cap & Post-Coupon Delivery Agreement: ${JSON.stringify(cartMathAgreement)}`);
    if (!cartMathAgreement.cappedDisc?.includes('5,000') || !cartMathAgreement.delivTxt.includes('80') || !cartMathAgreement.totalTxt.includes('4,643')) {
      throw new Error('Client cart math disagreed on DECANT8 5,000 cap or NEFERTUM10 post-coupon ৳80 delivery');
    }

    // Wardrobe format persistence across reload
    await evaluate(`(() => {
      if (!window.STATE.wardrobe.has('V1')) window.toggleWardrobeItem('V1');
      window.openWardrobeDrawer();
      const sel = document.querySelector('#wardrobe-drawer .wardrobe-format-select[data-id="V1"]');
      if (sel) {
        sel.value = 'decant8';
        sel.dispatchEvent(new Event('change'));
      }
      window.closeWardrobeDrawer();
    })()`);
    await send('Page.reload', { ignoreCache: false });
    await new Promise(r => setTimeout(r, 1000));
    const persistedWardrobeFmt = await evaluate('window.STATE.wardrobeFormats?.V1');
    console.log(`✔ Wardrobe Chosen Decant Format Persisted Across Reload (V1): ${persistedWardrobeFmt}`);
    if (persistedWardrobeFmt !== 'decant8') {
      throw new Error(`Expected V1 wardrobe format decant8 after reload, got ${persistedWardrobeFmt}`);
    }

    // 360x800 Mobile Viewport Zero-Overflow, Header Controls & Notes Modal Fit Check
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 2, mobile: true });
    await new Promise(r => setTimeout(r, 450));
    await evaluate('window.openNotesModal("V1")');
    await new Promise(r => setTimeout(r, 500));
    const mobile360Check = await evaluate(`(() => {
      const searchBtnR = Math.round(document.getElementById('nav-search-btn')?.getBoundingClientRect().right || 999);
      const wardrobeBtnR = Math.round(document.getElementById('nav-wardrobe-btn')?.getBoundingClientRect().right || 999);
      const authBtnR = Math.round(document.getElementById('nav-auth-btn')?.getBoundingClientRect().right || 999);
      const cartBtnR = Math.round(document.querySelector('.nav__cart-btn')?.getBoundingClientRect().right || 999);
      const menuBtnR = Math.round(document.querySelector('.nav__menu-btn')?.getBoundingClientRect().right || 999);
      const modalCard = document.querySelector('#notes-modal .modal-card');
      const revForm = document.getElementById('product-review-form');
      const modalFits = modalCard ? (modalCard.scrollWidth <= modalCard.clientWidth + 2) : false;
      const formFits = revForm ? (revForm.scrollWidth <= revForm.clientWidth + 2) : false;
      return {
        innerW: window.innerWidth,
        docScrollW: document.documentElement.scrollWidth,
        bodyScrollW: document.body.scrollWidth,
        searchBtnR,
        wardrobeBtnR,
        authBtnR,
        cartBtnR,
        menuBtnR,
        modalFits,
        formFits
      };
    })()`);
    console.log(`✔ 360x800 Mobile Viewport Check: ${JSON.stringify(mobile360Check)}`);
    if (
      mobile360Check.docScrollW > 361 ||
      mobile360Check.bodyScrollW > 361 ||
      mobile360Check.searchBtnR > 360 ||
      mobile360Check.wardrobeBtnR > 360 ||
      mobile360Check.authBtnR > 360 ||
      mobile360Check.cartBtnR > 360 ||
      mobile360Check.menuBtnR > 360 ||
      !mobile360Check.modalFits ||
      !mobile360Check.formFits
    ) {
      throw new Error(`360px mobile viewport layout failure: ${JSON.stringify(mobile360Check)}`);
    }
    await evaluate('document.getElementById("modal-close-btn")?.click()');
    await send('Emulation.clearDeviceMetricsOverride');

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
