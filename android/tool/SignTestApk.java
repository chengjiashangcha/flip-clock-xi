import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.security.KeyStore;
import java.security.cert.X509Certificate;
import java.util.List;

class SignTestApk {
    public static void main(String[] args) throws Exception {
        char[] password = "android".toCharArray();
        File source = new File(args[0]);
        File output = new File(args[1]);
        KeyStore store = KeyStore.getInstance(new File(args[2]), password);
        KeyStore.PrivateKeyEntry entry = (KeyStore.PrivateKeyEntry) store.getEntry(
            "kejian-test", new KeyStore.PasswordProtection(password));
        ApkSigner.SignerConfig key = new ApkSigner.SignerConfig.Builder(
            "kejian-test", entry.getPrivateKey(), List.of((X509Certificate) entry.getCertificate())).build();
        new ApkSigner.Builder(List.of(key))
            .setInputApk(source)
            .setOutputApk(output)
            .setV1SigningEnabled(false)
            .setV2SigningEnabled(true)
            .setV3SigningEnabled(true)
            .build()
            .sign();
        ApkVerifier.Result result = new ApkVerifier.Builder(output).build().verify();
        if (!result.isVerified() || !result.isVerifiedUsingV2Scheme()) {
            throw new IllegalStateException("APK signature failed verification: " + result.getErrors());
        }
        System.out.println("APK verified using Android signing scheme v2.");
    }
}
