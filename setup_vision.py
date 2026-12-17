"""Verify or restore the pinned ONNX models and browser runtime. See VISION.md."""
import hashlib
from pathlib import Path
from urllib.request import urlopen

ASSETS = Path(__file__).parent / 'vision'
FILES = {
    'damage.onnx': (
        'https://huggingface.co/sosa123454321/cekicin-damage-yolo11m-neg-onnx/resolve/ee27c2556a5c873ce2ff959eb7e491bad60c23a8/model_quant.onnx',
        '8ce4fd14a2bdfde54dda0aab3ebc1f8b58e23ce1f5d6429337e4675338b4e75c',
    ),
    'parts.onnx': (
        'https://huggingface.co/sosa123454321/cekicin-damage-yolo11n-onnx/resolve/d1b028c3b7d7512d8da77497f283177bdb2cb86d/model.onnx',
        '0ff1edfd86ffb03b89de0bd5b4be1f81f83096ae1efec2ea24708dde7077f9ee',
    ),
    'ort.wasm.min.js': (
        'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort.wasm.min.js',
        '65e09376df69107e881b5c34d2d37aed333a366b6d941073ec518168e269b87d',
    ),
    'ort-wasm-simd-threaded.wasm': (
        'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.wasm',
        '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4',
    ),
    'ort-wasm-simd-threaded.mjs': (
        'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ort-wasm-simd-threaded.mjs',
        '30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8',
    ),
}


def install():
    ASSETS.mkdir(exist_ok=True)
    for name, (url, digest) in FILES.items():
        path = ASSETS / name
        if path.exists():
            if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                raise ValueError(f'Unexpected file already present: {path}')
            continue
        with urlopen(url, timeout=90) as response:
            payload = response.read(32_000_000)
        if hashlib.sha256(payload).hexdigest() != digest:
            raise ValueError(f'Checksum mismatch for {name}')
        with path.open('xb') as stream:
            stream.write(payload)
        print(f'Installed {name}')


if __name__ == '__main__':
    install()
