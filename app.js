(function () {
    "use strict";

    const API_URL = "PASTE_APPS_SCRIPT_WEB_APP_URL_HERE";
    const SESSION_KEY = "spreadsheet-manager-token";
    const PAGE_SIZE = 10;

    const state = {
        token: sessionStorage.getItem(SESSION_KEY) || "",
        headers: [],
        rows: [],
        filteredRows: [],
        page: 1,
        editRow: null
    };

    const els = {
        loginView: document.getElementById("loginView"),
        appView: document.getElementById("appView"),
        loginForm: document.getElementById("loginForm"),
        password: document.getElementById("password"),
        togglePassword: document.getElementById("togglePassword"),
        loginStatus: document.getElementById("loginStatus"),
        logoutButton: document.getElementById("logoutButton"),
        refreshButton: document.getElementById("refreshButton"),
        addButton: document.getElementById("addButton"),
        searchInput: document.getElementById("searchInput"),
        recordCount: document.getElementById("recordCount"),
        appStatus: document.getElementById("appStatus"),
        loadingState: document.getElementById("loadingState"),
        emptyState: document.getElementById("emptyState"),
        tableWrap: document.getElementById("tableWrap"),
        tableHead: document.getElementById("tableHead"),
        tableBody: document.getElementById("tableBody"),
        pagination: document.getElementById("pagination"),
        editorModal: document.getElementById("editorModal"),
        editorTitle: document.getElementById("editorTitle"),
        editorForm: document.getElementById("editorForm"),
        editorFields: document.getElementById("editorFields"),
        editorStatus: document.getElementById("editorStatus"),
        closeEditor: document.getElementById("closeEditor"),
        cancelEditor: document.getElementById("cancelEditor"),
        saveEditor: document.getElementById("saveEditor")
    };

    function setStatus(element, message, success) {
        element.textContent = message;
        element.classList.toggle("success", Boolean(success));
    }

    function apiUrlConfigured() {
        return API_URL.startsWith("https://script.google.com/");
    }

    async function api(action, payload) {
        if (!apiUrlConfigured()) {
            throw new Error("URL Apps Script belum dikonfigurasi di app.js.");
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20000);
        try {
            const response = await fetch(API_URL, {
                method: "POST",
                redirect: "follow",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({ action, ...payload }),
                signal: controller.signal
            });

            const result = await response.json();
            if (!response.ok || !result.ok) {
                throw new Error(result.error || "Permintaan gagal.");
            }
            return result;
        } catch (error) {
            if (error.name === "AbortError") {
                throw new Error("Koneksi ke spreadsheet terlalu lama.");
            }
            throw error;
        } finally {
            clearTimeout(timeout);
        }
    }

    function showApp() {
        els.loginView.hidden = true;
        els.appView.hidden = false;
        loadRows();
    }

    function showLogin() {
        state.token = "";
        sessionStorage.removeItem(SESSION_KEY);
        els.appView.hidden = true;
        els.loginView.hidden = false;
        els.password.value = "";
        els.password.focus();
    }

    async function login(event) {
        event.preventDefault();
        setStatus(els.loginStatus, "Memeriksa password...");
        const password = els.password.value;
        if (!password) {
            setStatus(els.loginStatus, "Password wajib diisi.");
            return;
        }

        try {
            const result = await api("login", { password });
            state.token = result.token;
            sessionStorage.setItem(SESSION_KEY, result.token);
            setStatus(els.loginStatus, "", false);
            showApp();
        } catch (error) {
            setStatus(els.loginStatus, error.message);
        }
    }

    async function logout() {
        let warning = "";
        if (state.token) {
            try {
                await api("logout", { token: state.token });
            } catch (error) {
                warning = "Sesi lokal ditutup, tetapi backend tidak dapat dijangkau: " + error.message;
            }
        }
        showLogin();
        if (warning) setStatus(els.loginStatus, warning);
    }

    async function loadRows() {
        els.loadingState.hidden = false;
        els.tableWrap.hidden = true;
        els.emptyState.hidden = true;
        setStatus(els.appStatus, "Memuat...");
        try {
            const result = await api("list", { token: state.token });
            state.headers = result.headers;
            state.rows = result.rows;
            state.page = 1;
            applySearch();
            setStatus(els.appStatus, "Data berhasil dimuat.", true);
        } catch (error) {
            if (error.message.includes("Sesi")) {
                showLogin();
                setStatus(els.loginStatus, "Sesi berakhir. Silakan masuk kembali.");
                return;
            }
            setStatus(els.appStatus, error.message);
            els.loadingState.hidden = true;
            els.emptyState.hidden = false;
        }
    }

    function applySearch() {
        const query = els.searchInput.value.trim().toLowerCase();
        state.filteredRows = state.rows.filter((row) =>
            row.values.some((value) => String(value ?? "").toLowerCase().includes(query))
        );
        state.page = 1;
        renderTable();
    }

    function renderTable() {
        els.loadingState.hidden = true;
        els.tableHead.replaceChildren();
        els.tableBody.replaceChildren();
        els.pagination.replaceChildren();

        const total = state.filteredRows.length;
        els.recordCount.textContent = total === 1 ? "1 baris data" : `${total} baris data`;

        if (!state.headers.length || !total) {
            els.tableWrap.hidden = true;
            els.emptyState.hidden = false;
            return;
        }

        els.emptyState.hidden = true;
        els.tableWrap.hidden = false;

        state.headers.forEach((header) => {
            const th = document.createElement("th");
            th.scope = "col";
            th.textContent = header;
            els.tableHead.append(th);
        });
        const actionHead = document.createElement("th");
        actionHead.scope = "col";
        actionHead.textContent = "Aksi";
        els.tableHead.append(actionHead);

        const start = (state.page - 1) * PAGE_SIZE;
        const pageRows = state.filteredRows.slice(start, start + PAGE_SIZE);

        pageRows.forEach((row) => {
            const tr = document.createElement("tr");
            row.values.forEach((value) => {
                const td = document.createElement("td");
                td.textContent = value == null ? "" : String(value);
                tr.append(td);
            });

            const actionCell = document.createElement("td");
            const actions = document.createElement("div");
            actions.className = "actions";
            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.className = "button ghost";
            editButton.textContent = "Ubah";
            editButton.addEventListener("click", () => openEditor(row));
            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.className = "button danger";
            deleteButton.textContent = "Hapus";
            deleteButton.addEventListener("click", () => deleteRow(row));
            actions.append(editButton, deleteButton);
            actionCell.append(actions);
            tr.append(actionCell);
            els.tableBody.append(tr);
        });

        renderPagination();
    }

    function renderPagination() {
        const pageCount = Math.ceil(state.filteredRows.length / PAGE_SIZE);
        if (pageCount <= 1) return;

        const previous = document.createElement("button");
        previous.type = "button";
        previous.className = "button ghost";
        previous.textContent = "Sebelumnya";
        previous.disabled = state.page === 1;
        previous.addEventListener("click", () => {
            state.page -= 1;
            renderTable();
        });

        const label = document.createElement("span");
        label.textContent = `Halaman ${state.page} dari ${pageCount}`;

        const next = document.createElement("button");
        next.type = "button";
        next.className = "button ghost";
        next.textContent = "Berikutnya";
        next.disabled = state.page === pageCount;
        next.addEventListener("click", () => {
            state.page += 1;
            renderTable();
        });

        els.pagination.append(previous, label, next);
    }

    function openEditor(row) {
        state.editRow = row ? row.row : null;
        els.editorTitle.textContent = row ? "Ubah Data" : "Tambah Data";
        els.editorFields.replaceChildren();
        els.editorStatus.textContent = "";

        state.headers.forEach((header, index) => {
            const wrapper = document.createElement("div");
            const label = document.createElement("label");
            label.htmlFor = `field-${index}`;
            label.textContent = header;
            const input = document.createElement("input");
            input.id = `field-${index}`;
            input.name = header;
            input.value = row ? String(row.values[index] ?? "") : "";
            input.autocomplete = "off";
            wrapper.append(label, input);
            els.editorFields.append(wrapper);
        });

        els.editorModal.hidden = false;
        els.editorFields.querySelector("input")?.focus();
    }

    function closeEditor() {
        els.editorModal.hidden = true;
        state.editRow = null;
    }

    async function saveEditor(event) {
        event.preventDefault();
        const values = Array.from(els.editorFields.querySelectorAll("input")).map((input) => input.value);
        els.saveEditor.disabled = true;
        setStatus(els.editorStatus, "Menyimpan...");
        try {
            await api("upsert", { token: state.token, row: state.editRow, values });
            closeEditor();
            await loadRows();
        } catch (error) {
            setStatus(els.editorStatus, error.message);
        } finally {
            els.saveEditor.disabled = false;
        }
    }

    async function deleteRow(row) {
        if (!window.confirm("Hapus baris ini? Tindakan ini tidak dapat dibatalkan.")) return;
        setStatus(els.appStatus, "Menghapus...");
        try {
            await api("delete", { token: state.token, row: row.row });
            await loadRows();
        } catch (error) {
            setStatus(els.appStatus, error.message);
        }
    }

    els.loginForm.addEventListener("submit", login);
    els.togglePassword.addEventListener("click", () => {
        const isPassword = els.password.type === "password";
        els.password.type = isPassword ? "text" : "password";
        els.togglePassword.textContent = isPassword ? "Sembunyikan" : "Lihat";
    });
    els.logoutButton.addEventListener("click", logout);
    els.refreshButton.addEventListener("click", loadRows);
    els.addButton.addEventListener("click", () => openEditor(null));
    els.searchInput.addEventListener("input", applySearch);
    els.editorForm.addEventListener("submit", saveEditor);
    els.closeEditor.addEventListener("click", closeEditor);
    els.cancelEditor.addEventListener("click", closeEditor);
    els.editorModal.addEventListener("click", (event) => {
        if (event.target === els.editorModal) closeEditor();
    });

    if (state.token) {
        showApp();
    } else {
        showLogin();
    }
})();
