
/* PINKTALENT — Vanilla JS + Supabase */
(() => {
  const C = window.PINKTALENT_CONFIG || {};
  const configured = C.SUPABASE_URL && !C.SUPABASE_URL.includes("YOUR_") && C.SUPABASE_ANON_KEY && !C.SUPABASE_ANON_KEY.includes("YOUR_");
  const sb = configured ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
  const $ = s => document.querySelector(s);
  const money = n => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);
  const escapeHTML = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let talents = [], products = [], currentUser = null, currentProfile = null, activeTalent = null;

  function toast(msg, error = false) {
    const el = document.createElement("div");
    el.className = "toast" + (error ? " error" : "");
    el.textContent = msg;
    $("#toastRegion").append(el);
    setTimeout(() => el.remove(), 3600);
  }

  function icons() {
    if (window.lucide) lucide.createIcons();
  }

  function modal(html) {
    $("#modalContent").innerHTML = html;
    $("#modalBackdrop").classList.remove("hidden");
    icons();
  }

  function closeModal() {
    $("#modalBackdrop").classList.add("hidden");
    $("#modalContent").innerHTML = "";
  }

  function img(url, fallback = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=700&q=80") {
    return escapeHTML(url || fallback);
  }

  function requireConfig() {
    if (!sb) {
      toast("Isi SUPABASE_URL dan SUPABASE_ANON_KEY di config.js terlebih dahulu.", true);
      return false;
    }
    return true;
  }

  async function init() {
    $("#year").textContent = new Date().getFullYear();

    $("#modalClose").addEventListener("click", closeModal);
    $("#modalBackdrop").addEventListener("click", e => {
      if (e.target.id === "modalBackdrop") closeModal();
    });

    $("#authBtn").addEventListener("click", showAuth);
    $("#profileBtn").addEventListener("click", showProfile);
    $("#historyBtn").addEventListener("click", showHistory);

    $("#talentSearch").addEventListener("input", renderTalents);
    $("#categoryFilter").addEventListener("change", renderTalents);

    if (!requireConfig()) {
      renderEmptySetup();
      icons();
      return;
    }

    const { data: { session } } = await sb.auth.getSession();
    if (session) await setUser(session.user);

    sb.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    await loadPublicData();
    icons();
  }

  function renderEmptySetup() {
    $("#talentGrid").innerHTML = '<div class="empty-state">Hubungkan Supabase melalui <b>config.js</b> untuk memuat data talent.</div>';
    $("#classGrid").innerHTML = "";
  }

  async function setUser(user) {
    currentUser = user;
    currentProfile = null;

    if (user) {
      const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      currentProfile = data || null;
    }

    $("#authBtn").classList.toggle("hidden", !!user);
    $("#profileBtn").classList.toggle("hidden", !user);
    $("#profileBtn").title = user?.email || "Profile";

    if (user && currentProfile?.role === "ADMIN") renderAdminShortcut();
  }

  function renderAdminShortcut() {
    if ($("#adminShortcut")) return;

    const b = document.createElement("button");
    b.id = "adminShortcut";
    b.className = "btn btn-soft";
    b.textContent = "Admin";
    b.onclick = showAdmin;
    $(".nav-actions").prepend(b);
  }

  // Hanya mengambil talent dan produk aktif untuk halaman publik.
  async function loadPublicData() {
    const [t, p] = await Promise.all([
      sb.from("talents")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),

      sb.from("products")
        .select("id,talent_id,title,description,price,duration,thumbnail,cover_image,is_active,created_at,talents(name)")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
    ]);

    if (t.error || p.error) {
      toast(t.error?.message || p.error?.message, true);
      return;
    }

    talents = t.data || [];
    products = p.data || [];

    fillCategories();
    renderTalents();
    renderClasses();
    icons();
  }

  function fillCategories() {
    const sel = $("#categoryFilter");
    const old = sel.value;
    const cats = [...new Set(talents.map(x => x.specialization).filter(Boolean))];

    sel.innerHTML = '<option value="">Semua kategori</option>' +
      cats.map(x => `<option>${escapeHTML(x)}</option>`).join("");

    sel.value = old;
  }

  function renderTalents() {
    const q = $("#talentSearch").value.toLowerCase();
    const cat = $("#categoryFilter").value;

    const list = talents.filter(t =>
      (!cat || t.specialization === cat) &&
      [t.name, t.specialization, t.description].join(" ").toLowerCase().includes(q)
    );

    $("#talentGrid").innerHTML = list.length
      ? list.map(t => `
        <article class="talent-card">
          <div class="talent-photo">
            <img loading="lazy" src="${img(t.profile_image)}" alt="${escapeHTML(t.name)}">
            <span class="specialty">${escapeHTML(t.specialization || "Talent")}</span>
          </div>
          <div class="talent-info">
            <h3>${escapeHTML(t.name)}</h3>
            <p>${escapeHTML(t.description || "Discover classes and exclusive learning content.")}</p>
            <div class="talent-foot">
              <small><i data-lucide="book-open"></i> ${products.filter(p => p.talent_id === t.id).length} classes</small>
              <button class="view-btn" data-view="${t.id}">View <i data-lucide="arrow-up-right"></i></button>
            </div>
          </div>
        </article>
      `).join("")
      : '<p>Belum ada talent yang cocok.</p>';

    $("#talentGrid").querySelectorAll("[data-view]").forEach(b => {
      b.onclick = () => showTalent(b.dataset.view);
    });

    icons();
  }

  function renderClasses() {
    const list = products.slice(0, 6);

    $("#classGrid").innerHTML = list.length
      ? list.map(p => `
        <article class="class-card">
          <div class="class-thumb">
            <img loading="lazy" src="${img(p.thumbnail)}" alt="${escapeHTML(p.title)}">
            <span class="exclusive">Talent Amanah & Terverifikasi.</span>
          </div>
          <div class="class-info">
            <div class="class-meta">
              <span>${escapeHTML(p.talents?.name || "GOODTALENT")}</span>
              <span>${escapeHTML(p.duration || "Self paced")}</span>
            </div>
            <h3>${escapeHTML(p.title)}</h3>
            <p>${escapeHTML(p.description || "Exclusive learning material.")}</p>
            <div class="talent-foot">
              <span class="price">${money(p.price)}</span>
              <button class="view-btn" data-buy="${p.id}">Order</button>
            </div>
          </div>
        </article>
      `).join("")
      : '<p>Belum ada Produk tersedia.</p>';

    $("#classGrid").querySelectorAll("[data-buy]").forEach(b => {
      b.onclick = () => showBuy(b.dataset.buy);
    });
  }

  async function showTalent(id) {
    const t = talents.find(x => x.id === id);
    if (!t) return;

    activeTalent = t;
    const list = products.filter(p => p.talent_id === id);

    $("#app").classList.add("hidden");
    $("#routeOutlet").classList.remove("hidden");

    $("#routeOutlet").innerHTML = `
      <button class="text-link" id="backHome"><i data-lucide="arrow-left"></i> Kembali</button>
      <div class="detail-layout" style="margin-top:18px">
        <section class="detail-main">
          <img src="${img(t.profile_image)}" alt="${escapeHTML(t.name)}">
          <span class="eyebrow">${escapeHTML(t.specialization || "TALENT")}</span>
          <h1>${escapeHTML(t.name)}</h1>
          <p>${escapeHTML(t.description || "")}</p>
          <h3>About this talent</h3>
          <p>${escapeHTML(t.bio || t.description || "")}</p>
          <p>${t.contact ? `<a class="text-link" target="_blank" rel="noopener" href="${safeUrl(t.contact)}"><i data-lucide="message-circle"></i> Contact talent</a>` : ""}</p>
          <h3>Classes by ${escapeHTML(t.name)}</h3>
          <p>Temukan materi eksklusif yang tersedia dari talent ini.</p>
        </section>
        <aside class="detail-side">
          <h3>Exclusive classes</h3>
          ${list.length ? list.map(p => `
            <div class="product-row">
              <img src="${img(p.thumbnail)}" alt="">
              <div>
                <b>${escapeHTML(p.title)}</b>
                <p>${escapeHTML(p.duration || "Self paced")} · ${money(p.price)}</p>
                <button class="view-btn" data-buy="${p.id}">Beli class</button>
              </div>
            </div>
          `).join("") : "<p>Belum ada kelas.</p>"}
        </aside>
      </div>
    `;

    $("#backHome").onclick = () => {
      $("#routeOutlet").classList.add("hidden");
      $("#app").classList.remove("hidden");
      history.replaceState(null, "", location.pathname + "#talents");
    };

    $("#routeOutlet").querySelectorAll("[data-buy]").forEach(b => {
      b.onclick = () => showBuy(b.dataset.buy);
    });

    history.replaceState(null, "", `?talent=${encodeURIComponent(t.id)}`);
    icons();
  }

  function safeUrl(s) {
    try {
      const u = new URL(s);
      return ["https:", "http:"].includes(u.protocol) ? u.href : "#";
    } catch {
      return "#";
    }
  }

  function showBuy(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;

    const t = talents.find(x => x.id === p.talent_id);

    modal(`
      <span class="eyebrow">TALENT Terverifikasi Dan Terpercaya.</span>
      <h2>${escapeHTML(p.title)}</h2>
      <p>By ${escapeHTML(t?.name || "GOODTALENT")}</p>
      <img src="${img(p.thumbnail)}" style="width:100%;height:190px;object-fit:cover;border-radius:15px">
      <p>${escapeHTML(p.description || "")}</p>
      <div style="display:flex;justify-content:space-between;margin:20px 0;font-weight:800">
        <span>Total</span>
        <span style="color:var(--deep)">${money(p.price)}</span>
      </div>
      <button class="btn btn-primary" id="continueBuy" style="width:100%">
        Lanjutkan Pembayaran <i data-lucide="arrow-right"></i>
      </button>
    `);

    $("#continueBuy").onclick = () => createOrder(p);
  }

  async function createOrder(p) {
    if (!currentUser) {
      closeModal();
      showAuth();
      toast("Login terlebih dahulu untuk membeli kelas.");
      return;
    }

    const { data, error } = await sb.functions.invoke("create-order", {
      body: { product_id: p.id }
    });

    if (error || !data?.order) {
      toast(data?.error || error?.message || "Gagal membuat transaksi.", true);
      return;
    }

    closeModal();
    showPayment(data.order, p);
  }

  function showPayment(order, p) {
    const t = talents.find(x => x.id === p.talent_id);

    modal(`
      <span class="eyebrow">Manual Payment</span>
      <h2>Scan & Bayar Sesuai Harga</h2>
      <p>Order ${escapeHTML(order.order_code)} · ${escapeHTML(t?.name || "Talent")}</p>
      <div style="background:#fff6fa;border-radius:16px;padding:16px;text-align:center">
        <img src="${img(t?.qris_image, "/assets/qris-placeholder.svg")}" style="width:220px;height:220px;object-fit:contain;background:white;border-radius:12px;padding:8px" alt="QRIS talent">
        <p><b>${money(order.amount)}</b></p>
        <small>Bayar sesuai nominal di atas. Pembayaran Akan Diteruskan Ke Bank/E-wallet Milik Talent.</small>
      </div>
      <form id="proofForm" class="form-stack">
        <label class="field">Upload bukti pembayaran<input type="file" id="proofFile" accept="image/*" required></label>
        <button class="btn btn-primary">Kirim konfirmasi pembayaran</button>
      </form>
      <p>Talent Terverifikasi & Terpecaya Oleh Admin.</p>
    `);

    $("#proofForm").onsubmit = e => submitProof(e, order.id);
  }

  async function submitProof(e, orderId) {
    e.preventDefault();

    const file = $("#proofFile").files[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      toast("Ukuran file maksimal 5 MB.", true);
      return;
    }

    const ext = file.name.split(".").pop().toLowerCase();

    if (!["jpg", "jpeg", "png", "webp"].includes(ext)) {
      toast("Format bukti harus JPG, PNG, atau WEBP.", true);
      return;
    }

    const path = `${currentUser.id}/${orderId}/${Date.now()}.${ext}`;

    const { error: upErr } = await sb.storage.from("payment-proofs").upload(path, file, {
      contentType: file.type,
      upsert: false
    });

    if (upErr) {
      toast(upErr.message, true);
      return;
    }

    const { error } = await sb.from("orders")
      .update({ payment_proof: path, status: "PENDING" })
      .eq("id", orderId)
      .eq("user_id", currentUser.id);

    if (error) {
      toast(error.message, true);
      return;
    }

    closeModal();
    toast("Konfirmasi terkirim. Pembayaran menunggu verifikasi admin.");
    showOrderStatus(orderId);
  }

  async function showOrderStatus(id) {
    const { data, error } = await sb.from("orders")
      .select("*,products(title),talents(name)")
      .eq("id", id)
      .single();

    if (error) {
      toast(error.message, true);
      return;
    }

    modal(`
      <span class="eyebrow">ORDER STATUS</span>
      <h2>${escapeHTML(data.products?.title || "Order")}</h2>
      <p>Talent: ${escapeHTML(data.talents?.name || "-")}</p>
      <p>Total: <b>${money(data.amount)}</b></p>
      <span class="status-pill">${escapeHTML(data.status)}</span>
      <p>${data.status === "PAID"
        ? "Pembayaran terverifikasi. Konten dapat diakses dari riwayat pembelian."
        : "Transaksi kamu sedang dalam proses pengecekan. Silakan tunggu konfirmasi manual dari admin/talent."}</p>
      <button class="btn btn-primary" id="statusDone">Selesai</button>
    `);

    $("#statusDone").onclick = closeModal;
  }

  function showAuth() {
    modal(`
      <span class="eyebrow">WELCOME TO GirlCam</span>
      <h2 id="authTitle">Welcome back.</h2>
      <p id="authDesc">Login untuk menyimpan Dan melihat pembelianmu.</p>
      <form id="authForm" class="form-stack">
        <label class="field">Email<input id="authEmail" type="email" required autocomplete="email"></label>
        <label class="field">Password<input id="authPass" type="password" minlength="8" required autocomplete="current-password"></label>
        <label class="field hidden" id="nameField">Nama lengkap<input id="authName" autocomplete="name"></label>
        <button class="btn btn-primary" id="authSubmit">Login</button>
      </form>
      <p><button class="text-link" id="toggleAuth">Belum punya akun? Register</button> · <button class="text-link" id="forgotBtn">Lupa password?</button></p>
    `);

    let mode = "login";

    $("#toggleAuth").onclick = () => {
      mode = mode === "login" ? "register" : "login";
      $("#authTitle").textContent = mode === "login" ? "Welcome back." : "Create your account.";
      $("#nameField").classList.toggle("hidden", mode !== "register");
      $("#authSubmit").textContent = mode === "login" ? "Login" : "Register";
      $("#toggleAuth").textContent = mode === "login" ? "Belum punya akun? Register" : "Sudah punya akun? Login";
    };

    $("#forgotBtn").onclick = forgotPassword;

    $("#authForm").onsubmit = async e => {
      e.preventDefault();

      const email = $("#authEmail").value.trim();
      const password = $("#authPass").value;

      if (mode === "login") {
        const { error } = await sb.auth.signInWithPassword({ email, password });

        if (error) toast(error.message, true);
        else {
          closeModal();
          toast("Berhasil login.");
        }
      } else {
        const { error } = await sb.auth.signUp({
          email,
          password,
          options: { data: { full_name: $("#authName").value.trim() } }
        });

        if (error) toast(error.message, true);
        else {
          toast("Registrasi berhasil. Periksa email untuk verifikasi jika diminta.");
          closeModal();
        }
      }
    };
  }

  async function forgotPassword() {
    const email = $("#authEmail").value.trim();

    if (!email) {
      toast("Isi email terlebih dahulu.", true);
      return;
    }

    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: location.origin
    });

    toast(error ? error.message : "Link reset password telah dikirim jika email terdaftar.", !!error);
  }

  function showProfile() {
    if (!currentUser) return;

    modal(`
      <span class="eyebrow">YOUR ACCOUNT</span>
      <h2>${escapeHTML(currentProfile?.full_name || currentUser.email)}</h2>
      <p>${escapeHTML(currentUser.email)}</p>
      <div class="form-stack">
        <button class="btn btn-soft" id="profileHistory">Riwayat pembelian</button>
        <button class="btn btn-primary" id="logoutBtn">Logout</button>
      </div>
    `);

    $("#profileHistory").onclick = showHistory;

    $("#logoutBtn").onclick = async () => {
      await sb.auth.signOut();
      closeModal();
      toast("Kamu telah logout.");
    };
  }

  async function openPurchasedContent(orderId) {
    const { data, error } = await sb.functions.invoke("get-purchased-content", {
      body: { order_id: orderId }
    });

    if (error || data?.error) {
      toast(data?.error || error?.message || "Konten tidak dapat dibuka.", true);
      return;
    }

    const c = data.content;

    modal(`
      <span class="eyebrow">YOUR EXCLUSIVE CLASS</span>
      <h2>${escapeHTML(c.title)}</h2>
      <p>By ${escapeHTML(c.talent_name)}</p>
      ${c.cover_image ? `<img src="${img(c.cover_image)}" style="width:100%;max-height:420px;object-fit:cover;border-radius:16px" alt="">` : ""}
      <p>${escapeHTML(c.description || "")}</p>
      <h3>Materi pembelajaran</h3>
      <ol>${(c.tutorial_steps || []).map(x => `<li style="padding:7px 0;color:#766675">${escapeHTML(x)}</li>`).join("")}</ol>
      ${c.signed_url
        ? `<a class="btn btn-primary" href="${safeUrl(c.signed_url)}" target="_blank" rel="noopener">Buka materi privat <i data-lucide="external-link"></i></a>`
        : "<p>Talent belum mengunggah file materi privat. Materi tertulis di atas tetap dapat dipelajari.</p>"}
      <p style="margin-top:20px">Pembayaran telah diverifikasi. Selamat belajar!</p>
    `);
  }

  async function showHistory() {
    if (!currentUser) {
      showAuth();
      return;
    }

    const { data, error } = await sb.from("orders")
      .select("id,order_code,amount,status,created_at,products(title),talents(name)")
      .eq("user_id", currentUser.id)
      .order("created_at", { ascending: false });

    if (error) {
      toast(error.message, true);
      return;
    }

    modal(`
      <span class="eyebrow">YOUR LEARNING JOURNEY</span>
      <h2>Riwayat transaksi</h2>
      ${data?.length ? data.map(o => `
        <div class="product-row">
          <div style="flex:1">
            <b>${escapeHTML(o.products?.title || "Class")}</b>
            <p>${escapeHTML(o.order_code)} · ${new Date(o.created_at).toLocaleDateString("id-ID")}</p>
            <p>${money(o.amount)} · <b>${escapeHTML(o.status)}</b></p>
            ${o.status === "PENDING" ? `<button class="view-btn" data-status="${o.id}">Lihat status</button>` : ""}
            ${o.status === "PAID" ? `<button class="view-btn" data-content="${o.id}">Open</button>` : ""}
          </div>
        </div>
      `).join("") : "<p>Belum ada transaksi.</p>"}
    `);

    $("#modalContent").querySelectorAll("[data-status]").forEach(b => {
      b.onclick = () => showOrderStatus(b.dataset.status);
    });

    $("#modalContent").querySelectorAll("[data-content]").forEach(b => {
      b.onclick = () => openPurchasedContent(b.dataset.content);
    });
  }

  // ADMIN DASHBOARD
  async function showAdmin() {
    if (currentProfile?.role !== "ADMIN") {
      toast("Akses admin ditolak.", true);
      return;
    }

    const [t, p, o] = await Promise.all([
      sb.from("talents")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),

      sb.from("products")
        .select("*,talents(name)")
        .eq("is_active", true)
        .order("created_at", { ascending: false }),

      sb.from("orders")
        .select("*,profiles(full_name,email),products(title),talents(name)")
        .order("created_at", { ascending: false })
    ]);

    if (t.error || p.error || o.error) {
      toast(t.error?.message || p.error?.message || o.error?.message, true);
      return;
    }

    // Ambil hanya data aktif untuk ditampilkan pada tab admin.
    const activeTalents = t.data || [];
    const activeProducts = p.data || [];
    const allOrders = o.data || [];

    modal(`
      <span class="eyebrow">CONTROL CENTER</span>
      <h2>Admin dashboard</h2>
      <div class="admin-tabs">
        <button class="view-btn" data-tab="talents">Talents (${activeTalents.length})</button>
        <button class="view-btn" data-tab="products">Products (${activeProducts.length})</button>
        <button class="view-btn" data-tab="orders">Orders (${allOrders.length})</button>
      </div>
      <div id="adminPanel" style="margin-top:18px"></div>
    `);

    const panel = $("#adminPanel");

    const draw = tab => {
      if (tab === "talents") {
        panel.innerHTML = `
          <button class="btn btn-primary" id="addTalent">Add talent</button>
          ${activeTalents.length
            ? activeTalents.map(x => `
              <div class="product-row">
                <img src="${img(x.profile_image)}">
                <div>
                  <b>${escapeHTML(x.name)}</b>
                  <p>${escapeHTML(x.specialization)}</p>
                  <button class="view-btn" data-edit-talent="${x.id}">Edit</button>
                  <button class="view-btn" data-del-talent="${x.id}">Delete</button>
                </div>
              </div>
            `).join("")
            : "<p>Belum ada talent aktif.</p>"}
        `;
      }

      if (tab === "products") {
        panel.innerHTML = `
          <button class="btn btn-primary" id="addProduct">Add class</button>
          ${activeProducts.length
            ? activeProducts.map(x => `
              <div class="product-row">
                <img src="${img(x.thumbnail)}">
                <div>
                  <b>${escapeHTML(x.title)}</b>
                  <p>${money(x.price)} · ${escapeHTML(x.talents?.name || "")}</p>
                  <button class="view-btn" data-edit-product="${x.id}">Edit</button>
                  <button class="view-btn" data-del-product="${x.id}">Delete</button>
                </div>
              </div>
            `).join("")
            : "<p>Belum ada produk aktif.</p>"}
        `;
      }

      if (tab === "orders") {
        panel.innerHTML = allOrders.length
          ? allOrders.map(x => `
            <div class="product-row">
              <div style="flex:1">
                <b>${escapeHTML(x.order_code)} · ${escapeHTML(x.products?.title || "")}</b>
                <p>${escapeHTML(x.profiles?.email || "")} · ${money(x.amount)} · ${escapeHTML(x.status)}</p>
                ${x.payment_proof ? `<button class="view-btn" data-proof="${x.id}">Lihat bukti</button>` : ""}
                <select data-order-status="${x.id}">
                  <option ${x.status === "PENDING" ? "selected" : ""}>PENDING</option>
                  <option ${x.status === "PAID" ? "selected" : ""}>PAID</option>
                  <option ${x.status === "REJECTED" ? "selected" : ""}>REJECTED</option>
                </select>
                <button class="view-btn" data-save-order="${x.id}">Simpan</button>
              </div>
            </div>
          `).join("")
          : "<p>Belum ada pesanan.</p>";
      }
    };

    $("#modalContent").querySelectorAll("[data-tab]").forEach(b => {
      b.onclick = () => draw(b.dataset.tab);
    });

    draw("talents");
    $("#modalContent").addEventListener("click", adminClick);
  }

  async function adminClick(e) {
    const b = e.target.closest("button");
    if (!b) return;

    if (b.id === "addTalent") return talentForm();
    if (b.id === "addProduct") return productForm();

    if (b.dataset.editTalent) return talentForm(b.dataset.editTalent);
    if (b.dataset.editProduct) return productForm(b.dataset.editProduct);

    if (b.dataset.delTalent) return removeRow("talents", b.dataset.delTalent);
    if (b.dataset.delProduct) return removeRow("products", b.dataset.delProduct);

    if (b.dataset.saveOrder) return updateOrder(b.dataset.saveOrder);
    if (b.dataset.proof) return showProof(b.dataset.proof);
  }

  // SOFT DELETE: produk/talent dinonaktifkan, bukan dihapus permanen.
  async function removeRow(table, id) {
    const label = table === "talents" ? "talent" : "produk";

    if (!confirm(`Nonaktifkan ${label} ini? Data dan riwayat pesanan tetap tersimpan.`)) {
      return;
    }

    try {
      if (table === "talents") {
        // Nonaktifkan produk milik talent terlebih dahulu.
        const { data: productRows, error: productError } = await sb
          .from("products")
          .update({ is_active: false })
          .eq("talent_id", id)
          .eq("is_active", true)
          .select("id");

        if (productError) throw productError;

        // Pastikan talent berhasil dinonaktifkan.
        const { data: talentRows, error: talentError } = await sb
          .from("talents")
          .update({ is_active: false })
          .eq("id", id)
          .eq("is_active", true)
          .select("id");

        if (talentError) throw talentError;

        if (!talentRows || talentRows.length === 0) {
          throw new Error("Talent tidak berubah. Periksa izin UPDATE pada RLS tabel talents.");
        }

      } else if (table === "products") {
        const { data: productRows, error } = await sb
          .from("products")
          .update({ is_active: false })
          .eq("id", id)
          .eq("is_active", true)
          .select("id");

        if (error) throw error;

        if (!productRows || productRows.length === 0) {
          throw new Error("Produk tidak berubah. Periksa izin UPDATE pada RLS tabel products.");
        }

      } else {
        throw new Error("Tabel tidak dikenal.");
      }

      toast(`${label.charAt(0).toUpperCase() + label.slice(1)} berhasil dinonaktifkan.`);

      // Perbarui cache data dan buka ulang dashboard admin.
      await loadPublicData();
      await showAdmin();

    } catch (err) {
      toast(err.message || `Gagal menonaktifkan ${label}.`, true);
    }
  }

  async function uploadAsset(file, bucket, folder) {
    if (!file) return null;

    if (file.size > 8 * 1024 * 1024) {
      throw Error("Ukuran file maksimal 8 MB.");
    }

    const ext = file.name.split(".").pop().toLowerCase();

    if (!["jpg", "jpeg", "png", "webp"].includes(ext)) {
      throw Error("Gunakan gambar JPG, PNG, atau WEBP.");
    }

    const path = `${folder}/${crypto.randomUUID()}.${ext}`;

    const { data, error } = await sb.storage.from(bucket).upload(path, file, {
      contentType: file.type
    });

    if (error) throw error;

    if (bucket === "public-assets") {
      const { data: u } = sb.storage.from(bucket).getPublicUrl(path);
      return u.publicUrl;
    }

    return path;
  }

  async function uploadPrivate(file, folder) {
    if (!file) return null;

    if (file.size > 100 * 1024 * 1024) {
      throw Error("Ukuran materi maksimal 100 MB.");
    }

    const allowed = ["application/pdf", "video/mp4", "video/webm", "application/zip"];

    if (!allowed.includes(file.type)) {
      throw Error("Materi privat harus PDF, MP4, WEBM, atau ZIP.");
    }

    const ext = file.name.split(".").pop().toLowerCase();
    const path = `${folder}/${crypto.randomUUID()}.${ext}`;

    const { error } = await sb.storage.from("private-content").upload(path, file, {
      contentType: file.type,
      upsert: false
    });

    if (error) throw error;
    return path;
  }

  async function talentForm(id) {
    const old = id ? talents.find(x => x.id === id) : {};

    modal(`
      <span class="eyebrow">TALENT MANAGEMENT</span>
      <h2>${id ? "Edit talent" : "Add new talent"}</h2>
      <form class="form-stack" id="talentForm">
        <label class="field">Nama<input name="name" required value="${escapeHTML(old?.name || "")}"></label>
        <label class="field">Spesialisasi<input name="specialization" required value="${escapeHTML(old?.specialization || "")}"></label>
        <label class="field">Deskripsi<textarea name="description">${escapeHTML(old?.description || "")}</textarea></label>
        <label class="field">Bio lengkap<textarea name="bio">${escapeHTML(old?.bio || "")}</textarea></label>
        <label class="field">Kontak URL WhatsApp/website<input name="contact" value="${escapeHTML(old?.contact || "")}" placeholder="https://wa.me/62..."></label>
        <label class="field">Foto profil<input name="profile" type="file" accept="image/*"></label>
        <label class="field">QRIS talent<input name="qris" type="file" accept="image/*"></label>
        <label class="field"><input type="checkbox" name="is_active" ${old?.is_active === false ? "" : "checked"}> Aktif</label>
        <button class="btn btn-primary">Simpan talent</button>
      </form>
    `);

    $("#talentForm").onsubmit = async e => {
      e.preventDefault();

      const f = e.currentTarget;
      const fd = new FormData(f);

      try {
        const profile = await uploadAsset(fd.get("profile"), "public-assets", "talents");
        const qris = await uploadAsset(fd.get("qris"), "public-assets", "qris");

        const row = {
          name: fd.get("name"),
          specialization: fd.get("specialization"),
          description: fd.get("description"),
          bio: fd.get("bio"),
          contact: fd.get("contact"),
          is_active: fd.get("is_active") === "on"
        };

        if (profile) row.profile_image = profile;
        if (qris) row.qris_image = qris;

        const res = id
          ? await sb.from("talents").update(row).eq("id", id)
          : await sb.from("talents").insert(row);

        if (res.error) throw res.error;

        toast("Talent tersimpan.");
        closeModal();
        await loadPublicData();
        showAdmin();

      } catch (err) {
        toast(err.message, true);
      }
    };
  }

  async function productForm(id) {
    const old = id ? products.find(x => x.id === id) : {};

    modal(`
      <span class="eyebrow">PRODUCT MANAGEMENT</span>
      <h2>${id ? "Edit class" : "Add new class"}</h2>
      <form class="form-stack" id="productForm">
        <label class="field">Talent
          <select name="talent_id" required>
            ${talents.map(t => `<option value="${t.id}" ${old?.talent_id === t.id ? "selected" : ""}>${escapeHTML(t.name)}</option>`).join("")}
          </select>
        </label>
        <label class="field">Nama class<input name="title" required value="${escapeHTML(old?.title || "")}"></label>
        <label class="field">Deskripsi<textarea name="description">${escapeHTML(old?.description || "")}</textarea></label>
        <label class="field">Harga (Rupiah)<input name="price" type="number" min="1000" required value="${old?.price || ""}"></label>
        <label class="field">Durasi<input name="duration" value="${escapeHTML(old?.duration || "")}" placeholder="2 jam 30 menit"></label>
        <label class="field">Thumbnail<input name="thumbnail" type="file" accept="image/*"></label>
        <label class="field">Cover 3:4<input name="cover" type="file" accept="image/*"></label>
        <label class="field">Materi / langkah (satu materi per baris)
          <textarea name="steps">${escapeHTML((old?.tutorial_steps || []).join("\n"))}</textarea>
        </label>
        <label class="field">File materi privat (opsional)<input name="content" type="file"></label>
        <label class="field"><input type="checkbox" name="is_active" ${old?.is_active === false ? "" : "checked"}> Aktif</label>
        <button class="btn btn-primary">Simpan class</button>
      </form>
    `);

    $("#productForm").onsubmit = async e => {
      e.preventDefault();

      const fd = new FormData(e.currentTarget);

      try {
        const thumb = await uploadAsset(fd.get("thumbnail"), "public-assets", "products");
        const cover = await uploadAsset(fd.get("cover"), "public-assets", "covers");
        const content = await uploadPrivate(fd.get("content"), "classes");

        const row = {
          talent_id: fd.get("talent_id"),
          title: fd.get("title"),
          description: fd.get("description"),
          price: Number(fd.get("price")),
          duration: fd.get("duration"),
          tutorial_steps: fd.get("steps").split("\n").map(x => x.trim()).filter(Boolean),
          is_active: fd.get("is_active") === "on"
        };

        if (thumb) row.thumbnail = thumb;
        if (cover) row.cover_image = cover;
        if (content) row.content_path = content;

        const res = id
          ? await sb.from("products").update(row).eq("id", id)
          : await sb.from("products").insert(row);

        if (res.error) throw res.error;

        toast("Class tersimpan.");
        closeModal();
        await loadPublicData();
        showAdmin();

      } catch (err) {
        toast(err.message, true);
      }
    };
  }

  async function updateOrder(id) {
    const status = $(`[data-order-status="${id}"]`)?.value;

    if (!["PENDING", "PAID", "REJECTED"].includes(status)) return;

    const { data, error } = await sb.functions.invoke("admin-update-order", {
      body: { order_id: id, status }
    });

    if (error || data?.error) {
      toast(data?.error || error?.message || "Gagal update.", true);
      return;
    }

    toast("Status transaksi diperbarui.");
    closeModal();
    showAdmin();
  }

  async function showProof(id) {
    const { data, error } = await sb.from("orders")
      .select("payment_proof")
      .eq("id", id)
      .single();

    if (error || !data?.payment_proof) {
      toast(error?.message || "Bukti tidak ditemukan.", true);
      return;
    }

    const { data: u, error: e } = await sb.storage
      .from("payment-proofs")
      .createSignedUrl(data.payment_proof, 120);

    if (e) {
      toast(e.message, true);
      return;
    }

    modal(`
      <h2>Bukti pembayaran</h2>
      <img src="${u.signedUrl}" style="width:100%;border-radius:15px" alt="Bukti pembayaran">
    `);
  }

  // ANIMATION SYSTEM
  function initMotion() {
    const revealSelector = ".hero-copy,.hero-art,.section-heading,.talent-card,.class-card,.join-banner,.detail-main,.detail-side";
    let observer = null;

    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: "0px 0px -28px 0px" });
    }

    const reveal = root => {
      if (!root || root.nodeType !== 1) return;

      const nodes = [];

      if (root.matches?.(revealSelector)) nodes.push(root);
      root.querySelectorAll?.(revealSelector).forEach(node => nodes.push(node));

      nodes.forEach(node => {
        if (node.classList.contains("reveal-on-scroll")) return;

        node.classList.add("reveal-on-scroll");

        if (node.matches(".talent-card,.class-card")) {
          const siblings = [...(node.parentElement?.children || [])]
            .filter(el => el.matches(".talent-card,.class-card"));

          node.style.setProperty(
            "--reveal-delay",
            `${Math.min(siblings.indexOf(node), 5) * 65}ms`
          );
        }

        if (observer) observer.observe(node);
        else node.classList.add("is-visible");
      });
    };

    reveal(document.body);

    const mutations = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(reveal));
    });

    mutations.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("pointerdown", event => {
      const target = event.target.closest("button,.btn,.view-btn,.icon-btn,.avatar-btn,.text-link");

      if (!target || target.disabled) return;

      const rect = target.getBoundingClientRect();
      const ripple = document.createElement("span");

      ripple.className = "ui-ripple";
      ripple.style.left = `${event.clientX - rect.left}px`;
      ripple.style.top = `${event.clientY - rect.top}px`;

      target.appendChild(ripple);

      ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
    }, { passive: true });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMotion();
    init();
  });

})();
