// Kullanım: node render.cjs <yükseklik 1920|1350> <çıktı.mp4>
//        veya node render.cjs <yükseklik> --stills <klasör> 1.0 5.5 ...   (kontrol için tek kareler)
// Önce kaynak kareleri çıkar:
//   mkdir -p rec && ffmpeg -i ../stok-kayit/out/stok-seslendirmeli-9x16.mp4 -vf "fps=30,crop=540:960:0:0,scale=1080:1920:flags=lanczos" -q:v 2 rec/f_%04d.jpg
//   (kaynak kayıtta uygulama ekranı yalnızca sol üstteki 540x960 alanda; geri kalanı gri, o yüzden kırpılıyor)
const path = require('path'); const fs = require('fs'); const { spawn, execFileSync } = require('child_process');
const { chromium } = require('playwright');
const H = parseInt(process.argv[2] || '1920', 10); const out = process.argv[3];
const SRC = path.join(__dirname, '../stok-kayit/out/stok-seslendirmeli-9x16.mp4');
const FPS = 30;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: H }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'index.html') + '?h=' + H);
  await page.evaluate(() => document.fonts.ready);
  const clip = { x: 0, y: 0, width: 1080, height: H };

  if (out === '--stills') {
    const dir = process.argv[4]; fs.mkdirSync(dir, { recursive: true });
    for (const t of process.argv.slice(5)) {
      await page.evaluate((t) => window.render(t), parseFloat(t));
      await page.screenshot({ path: path.join(dir, `t_${t}.jpg`), type: 'jpeg', quality: 85, clip });
    }
    await browser.close(); return;
  }

  const { SEGS, TOTAL } = await page.evaluate(() => ({ SEGS: window.SEGS, TOTAL: window.TOTAL }));

  // Ses: seslendirmeli aralıklar (1x) aynen, hızlandırılan aralıklar yerine sessizlik, sonda 2,5 sn kuyruk
  const tmpAudio = out.replace(/\.mp4$/, '.tmp.m4a');
  const parts = [], labels = [];
  SEGS.forEach(([a, b, d], i) => {
    if (Math.abs((b - a) - d) < 1e-3) parts.push(`[0:a]atrim=${a}:${b},asetpts=PTS-STARTPTS[s${i}]`);
    else parts.push(`anullsrc=r=44100:cl=stereo,atrim=0:${d}[s${i}]`);
    labels.push(`[s${i}]`);
  });
  parts.push(`anullsrc=r=44100:cl=stereo,atrim=0:2.5[tail]`); labels.push('[tail]');
  parts.push(labels.map(l => l).join('') + `concat=n=${labels.length}:v=0:a=1,aformat=sample_rates=44100:channel_layouts=stereo,afade=t=out:st=${TOTAL - 1.2}:d=1.2[a]`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', SRC, '-filter_complex', parts.join(';'), '-map', '[a]', '-c:a', 'aac', '-b:a', '192k', tmpAudio]);

  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-i', tmpAudio, '-map', '0:v', '-map', '1:a', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
    '-c:a', 'copy', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const total = Math.round(TOTAL * FPS);
  for (let i = 0; i < total; i++) {
    await page.evaluate((t) => window.render(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92, clip });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 300 === 0) console.log(`kare ${i}/${total}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  fs.unlinkSync(tmpAudio);
  await browser.close(); console.log('bitti', out, (TOTAL).toFixed(2) + ' sn');
})().catch(e => { console.error(e); process.exit(1); });
