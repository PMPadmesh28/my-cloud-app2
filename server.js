require('dotenv').config();
const express = require('express');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// 1. Cloud Server Health Check API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'Healthy',
    runtime: process.env.VERCEL ? 'Vercel Serverless Cloud' : 'Node.js / Docker Container',
    uptime_sec: Math.floor(process.uptime()),
    memory_mb: (process.memoryUsage().rss / 1024 / 1024).toFixed(1)
  });
});

// 2. GET all Cloud Instances from DB
app.get('/api/instances', async (req, res) => {
  const { data, error } = await supabase
    .from('cloud_instances')
    .select('*')
    .order('id', { ascending: false });
  if (error) return res.status(500).json({ error: error.message });
  res.json(data);
});

// 3. POST: Provision (Launch) a new Cloud Instance
app.post('/api/instances', async (req, res) => {
  const { name, provider, region, vcpu, ram_gb } = req.body;
  if (!name || !provider || !region) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  const { data, error } = await supabase
    .from('cloud_instances')
    .insert([{
      name,
      provider,
      region,
      vcpu: Number(vcpu) || 2,
      ram_gb: Number(ram_gb) || 4,
      status: 'Running'
    }])
    .select();
  if (error) return res.status(500).json({ error: error.message });
  res.status(201).json(data[0]);
});

// 4. PATCH: Start / Stop an Instance
app.patch('/api/instances/:id', async (req, res) => {
  const { status } = req.body;
  const { data, error } = await supabase
    .from('cloud_instances')
    .update({ status })
    .eq('id', req.params.id)
    .select();
  if (error) return res.status(500).json({ error: error.message });
  res.json(data[0]);
});

// 5. DELETE: Terminate an Instance
app.delete('/api/instances/:id', async (req, res) => {
  const { error } = await supabase
    .from('cloud_instances')
    .delete()
    .eq('id', req.params.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ deleted: true });
});

// Serve Frontend
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Run locally / in Docker (Vercel handles serverless export automatically)
if (process.env.VERCEL !== '1') {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`CloudPulse API running on port ${PORT}`));
}

module.exports = app;