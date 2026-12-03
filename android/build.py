import argparse
import math
import os
from pathlib import Path
import shutil
import struct
import subprocess
from tempfile import TemporaryDirectory
import wave
from zipfile import ZipFile


ANDROID = Path(__file__).resolve().parent
ROOT = ANDROID.parent


def run(*command):
    subprocess.run([os.fspath(part) if isinstance(part, Path) else str(part) for part in command], check=True)


def arguments():
    parser = argparse.ArgumentParser(description="Build the Flip Clock Xi Android test APK.")
    parser.add_argument("--java-home", type=Path, required=True)
    parser.add_argument("--android-jar", type=Path, required=True)
    parser.add_argument("--aapt2", type=Path, required=True)
    parser.add_argument("--r8", type=Path, required=True, help="R8 or stand-alone D8 JAR")
    parser.add_argument("--apksig", type=Path, required=True)
    parser.add_argument("--key", type=Path, required=True, help="Local test-only PKCS12 keystore")
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "flip-clock-xi-0.7.0-android-test.apk")
    return parser.parse_args()


def write_cues(folder):
    folder.mkdir()
    sample_rate = 24000
    for name, length, notes in (
        ("chime", 0.32, ((0, 784, 0.36),)),
        ("finish_single", 0.29, ((0, 523, 0.48),)),
        ("finish_double", 0.48, ((0, 523, 0.48), (0.18, 659, 0.35))),
    ):
        samples = bytearray()
        for index in range(round(length * sample_rate)):
            time = index / sample_rate
            sample = 0
            for start, frequency, peak in notes:
                since = time - start
                if 0 <= since < 0.3:
                    envelope = min(1, since / 0.019, max(0, min(0.3, length - start) - since) / 0.04)
                    sample += peak * envelope * math.exp(-since / 0.13) * math.sin(math.tau * frequency * since)
            samples.extend(struct.pack("<h", round(sample * 32767)))
        with wave.open(str(folder / f"{name}.wav"), "wb") as output:
            output.setparams((1, 2, sample_rate, 0, "NONE", "not compressed"))
            output.writeframes(samples)


def build(args, stage):
    suffix = ".exe" if os.name == "nt" else ""
    aapt2 = args.aapt2.resolve()
    java = args.java_home / "bin" / f"java{suffix}"
    javac = args.java_home / "bin" / f"javac{suffix}"
    keytool = args.java_home / "bin" / f"keytool{suffix}"
    generated = stage / "generated"
    classes = stage / "classes"
    dex = stage / "dex"
    for folder in (generated, classes, dex):
        folder.mkdir()
    resources = stage / "res.zip"
    base = stage / "base.apk"
    assets = stage / "assets"
    shutil.copytree(ROOT / "web", assets)
    write_cues(assets / "cues")
    run(aapt2, "compile", "--dir", ANDROID / "res", "-o", resources)
    run(aapt2, "link", "-I", args.android_jar, "--manifest", ANDROID / "AndroidManifest.xml",
        "-A", assets, "-0", "ogg", "-0", "wav", "--java", generated, "-o", base, resources)
    source = [*sorted((ANDROID / "java").rglob("*.java")), *sorted(generated.rglob("*.java"))]
    run(javac, "--release", "8", "-encoding", "UTF-8", "-classpath", args.android_jar, "-d", classes, *source)
    libraries = ["--lib", args.android_jar]
    with ZipFile(args.android_jar) as framework:
        if "java/lang/Object.class" not in framework.namelist():
            libraries.extend(["--lib", args.java_home])
    run(java, "-cp", args.r8, "com.android.tools.r8.D8", "--min-api", "26", *libraries,
        "--output", dex, *sorted(classes.rglob("*.class")))
    for filename in dex.glob("*.dex"):
        with ZipFile(base, "a") as apk:
            apk.write(filename, filename.name)

    args.key.parent.mkdir(parents=True, exist_ok=True)
    if not args.key.is_file():
        run(keytool, "-genkeypair", "-alias", "kejian-test", "-keyalg", "RSA", "-keysize", "2048",
            "-validity", "3650", "-dname", "CN=Kejian Local Test", "-storetype", "PKCS12",
            "-keystore", args.key, "-storepass", "android", "-keypass", "android")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    run(java, "-cp", args.apksig, ANDROID / "tool" / "SignTestApk.java", base, args.output, args.key)
    print(args.output.resolve())


if __name__ == "__main__":
    with TemporaryDirectory(prefix="kejian-apk-") as temporary:
        build(arguments(), Path(temporary))
