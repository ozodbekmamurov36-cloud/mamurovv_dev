const PortfolioAPI = (() => {
  let client = null;
  let connected = false;

  function getUrl() {
    return (
      localStorage.getItem('portfolio_sb_url') ||
      window.PORTFOLIO_CONFIG?.supabaseUrl ||
      ''
    ).trim();
  }

  function init() {
    const url = getUrl();
    const key = window.PORTFOLIO_CONFIG?.supabaseKey || '';
    if (!url || !key || typeof supabase === 'undefined') {
      connected = false;
      client = null;
      return false;
    }
    client = supabase.createClient(url, key);
    connected = true;
    return true;
  }

  function isConnected() {
    return connected && !!client;
  }

  async function testConnection() {
    if (!init()) return { ok: false, error: "Supabase URL yo'q" };
    try {
      const { error } = await client.from('portfolio_settings').select('id').limit(1);
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  function saveUrl(url) {
    const trimmed = (url || '').trim().replace(/\/$/, '');
    localStorage.setItem('portfolio_sb_url', trimmed);
    window.PORTFOLIO_CONFIG.supabaseUrl = trimmed;
    init();
    return trimmed;
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem('portfolio_cache');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveLocal(data) {
    localStorage.setItem('portfolio_cache', JSON.stringify(data));
  }

  async function loadAll() {
    if (!isConnected()) {
      const cached = loadLocal();
      return cached || null;
    }

    const [settingsRes, projectsRes, foldersRes] = await Promise.all([
      client.from('portfolio_settings').select('*').eq('id', 1).maybeSingle(),
      client.from('portfolio_projects').select('*').order('created_at', { ascending: false }),
      client.from('portfolio_folders').select('name').order('name')
    ]);

    if (settingsRes.error) throw settingsRes.error;
    if (projectsRes.error) throw projectsRes.error;
    if (foldersRes.error) throw foldersRes.error;

    const data = {
      settings: settingsRes.data,
      projects: (projectsRes.data || []).map(rowToProject),
      folders: (foldersRes.data || []).map((f) => f.name)
    };

    saveLocal(data);
    return data;
  }

  function rowToProject(row) {
    return {
      id: row.id,
      name: row.name,
      desc: row.description || '',
      date: row.project_date || '',
      folder: row.folder || 'Websaytlar',
      tags: Array.isArray(row.tags) ? row.tags : [],
      img: row.image_url || ''
    };
  }

  function projectToRow(p) {
    return {
      id: p.id,
      name: p.name,
      description: p.desc || '',
      project_date: p.date || '',
      folder: p.folder || 'Websaytlar',
      tags: p.tags || [],
      image_url: p.img || ''
    };
  }

  async function upsertProject(project) {
    const row = projectToRow(project);
    if (!isConnected()) return { local: true };

    const { error } = await client.from('portfolio_projects').upsert(row);
    if (error) throw error;
    return { local: false };
  }

  async function removeProject(id) {
    if (!isConnected()) return;
    const { error } = await client.from('portfolio_projects').delete().eq('id', id);
    if (error) throw error;
  }

  async function upsertFolder(name) {
    if (!isConnected()) return;
    const { error } = await client
      .from('portfolio_folders')
      .upsert({ name }, { onConflict: 'name' });
    if (error) throw error;
  }

  async function saveSettings(settings) {
    const row = {
      id: 1,
      site_title: settings.siteTitle,
      bio: settings.bio,
      rank: settings.rank,
      theme_primary: settings.themeA,
      theme_secondary: settings.themeB,
      theme_mode: settings.themeMode || 'solid',
      rgb_speed: settings.rgbSpeed != null ? settings.rgbSpeed : 0.4,
      skills_json: settings.skillsJson || []
    };

    if (!isConnected()) {
      const cached = loadLocal() || { projects: [], folders: [] };
      cached.settings = row;
      saveLocal(cached);
      return;
    }

    const { error } = await client.from('portfolio_settings').upsert(row);
    if (error) throw error;

    const cached = loadLocal() || {};
    cached.settings = row;
    saveLocal(cached);
  }

  async function uploadImage(file) {
    if (!isConnected()) return null;
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `projects/${Date.now()}.${ext}`;
    const { error } = await client.storage
      .from('portfolio-images')
      .upload(path, file, { upsert: true });
    if (error) throw error;
    const { data } = client.storage.from('portfolio-images').getPublicUrl(path);
    return data.publicUrl;
  }

  function subscribe(onChange) {
    if (!isConnected()) return () => {};
    const channel = client
      .channel('portfolio-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'portfolio_projects' },
        onChange
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'portfolio_settings' },
        onChange
      )
      .subscribe();
    return () => client.removeChannel(channel);
  }

  return {
    init,
    isConnected,
    testConnection,
    saveUrl,
    getUrl,
    loadAll,
    loadLocal,
    saveLocal,
    upsertProject,
    removeProject,
    upsertFolder,
    saveSettings,
    uploadImage,
    subscribe
  };
})();
