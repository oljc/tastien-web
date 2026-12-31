type Point = { x: number; y: number };

const wave = 265;
const returnWave = 105;
const stagger = 45;
const blendTime = 135;
const settleTime = 185;
const random = (radius: number) => (Math.random() * 2 - 1) * radius;
const distanceSquared = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

function smooth(value: number) {
	const t = Math.max(0, Math.min(1, value));
	return t * t * (3 - 2 * t);
}

// Cut only visible pixels. A few individual grains break away from larger pieces of each stroke.
function fracture(ctx: CanvasRenderingContext2D, image: HTMLImageElement, impact: Point) {
	const { width, height } = ctx.canvas;
	const buffer = document.createElement("canvas");
	buffer.width = width;
	buffer.height = height;
	const source = buffer.getContext("2d");
	if (!source) return [];
	source.drawImage(image, 0, 0);
	const { data } = source.getImageData(0, 0, width, height);
	const pixels: Point[] = [];
	for (let i = 0; i < width * height; i++) {
		if (data[i * 4 + 3]) pixels.push({ x: i % width, y: Math.floor(i / width) });
	}
	const shard = (p: Point) => ({
		...p,
		mask: new Path2D(),
		range: Infinity,
		phase: random(Math.PI),
		speed: 0.032 + random(0.015),
	});
	const density = 0.055 + random(0.012);
	const seeds = pixels
		.filter((p) => Math.random() < density + 0.1 * Math.exp(-distanceSquared(p, impact) / 400))
		.map(shard);
	if (!seeds.length) return [];
	const pieces = [...seeds];
	for (const pixel of pixels) {
		const grain = Math.random() < 0.055;
		const piece = grain
			? shard(pixel)
			: seeds.reduce((a, b) => (distanceSquared(pixel, a) < distanceSquared(pixel, b) ? a : b));
		if (grain) pieces.push(piece);
		piece.range = Math.min(piece.range, Math.sqrt(distanceSquared(pixel, impact)));
		piece.mask.rect(pixel.x, pixel.y, 1, 1);
	}

	// The wave hits the nearest edge of each shard. Follow the preceding neighbor's vibration.
	const first = Math.min(...pieces.map((piece) => piece.range));
	return pieces
		.filter((piece) => Number.isFinite(piece.range))
		.map((piece) => {
			const { x, y, mask, range, phase, speed } = piece;
			let neighbor = piece;
			let gap = 9 ** 2;
			for (const other of pieces) {
				if (other.range >= range) continue;
				const d = distanceSquared(other, piece);
				if (d < gap) {
					neighbor = other;
					gap = d;
				}
			}
			const progress = (range - first) / Math.hypot(width, height);
			const strength = 0.78 + 0.55 * Math.exp(-range / 42);
			const direction = Math.atan2(y - impact.y, x - impact.x);
			const tilt = random(1.6);
			const radius = 4.4 + random(2.2);
			const lag = progress * returnWave + Math.random() * stagger;
			return (elapsed: number, ready: number, incoming: boolean) => {
				const age = Math.max(0, elapsed - progress * wave);
				const swap = elapsed - ready - lag;
				const blend = smooth(swap / blendTime);
				const opacity = incoming ? blend : 1 - blend;
				if (!opacity) return;
				const spread = strength * smooth(age / 94) * (1 - smooth((swap - blendTime) / settleTime));
				const pulse = strength * 5 * smooth(age / 44) * (1 - smooth((age - 44) / 120));
				const t = age * speed + phase;
				const echo = (age - 14) * neighbor.speed + neighbor.phase;
				const shake = 0.6 + Math.exp(-age / 600);
				const dx = radius * Math.cos(phase) + (0.6 * Math.sin(t) + 0.4 * Math.sin(echo)) * shake;
				const dy = radius * Math.sin(phase) + (0.6 * Math.cos(t * 1.31) + 0.4 * Math.cos(echo * 1.31)) * shake;
				ctx.save();
				ctx.translate(x + dx * spread + Math.cos(direction) * pulse, y + dy * spread + Math.sin(direction) * pulse);
				ctx.rotate((tilt + Math.sin(t * 0.8) * shake * 0.24) * spread);
				ctx.translate(-x, -y);
				ctx.clip(mask);
				ctx.globalAlpha = Math.sqrt(opacity);
				ctx.drawImage(image, 0, 0);
				ctx.restore();
			};
		});
}

export function startShatter(canvas: HTMLCanvasElement, original: HTMLImageElement, origin: Point) {
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	const ctx = canvas.getContext("2d");
	if (!ctx || reduced.matches) return;
	canvas.width = original.naturalWidth;
	canvas.height = original.naturalHeight;
	const impact = { x: origin.x * canvas.width, y: origin.y * canvas.height };
	const pieces = fracture(ctx, original, impact);
	if (!pieces.length) return;
	ctx.drawImage(original, 0, 0);
	canvas.hidden = false;
	const start = performance.now();
	let next = original;
	let incoming: typeof pieces = [];
	let ready = Infinity;
	let finish: (() => void) | undefined;

	const frame = (now: number) => {
		const elapsed = now - start;
		if (!canvas.isConnected || reduced.matches) {
			canvas.hidden = true;
			finish?.();
			return;
		}
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		if (elapsed >= ready + returnWave + stagger + blendTime + settleTime) {
			ctx.drawImage(next, 0, 0);
			finish?.();
			return;
		}
		for (const draw of pieces) draw(elapsed, ready, false);
		for (const draw of incoming) draw(elapsed, ready, true);
		requestAnimationFrame(frame);
	};
	requestAnimationFrame(frame);

	return (image = original) => {
		if (canvas.hidden) return Promise.resolve();
		next = image;
		incoming = image === original ? pieces : fracture(ctx, image, impact);
		ready = Math.max(wave + 30, performance.now() - start);
		return new Promise<void>((resolve) => {
			finish = resolve;
		});
	};
}
