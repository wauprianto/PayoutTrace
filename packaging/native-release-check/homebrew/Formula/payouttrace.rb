# Alpha distribution: verified exact public GitHub release bytes.
class Payouttrace < Formula
  desc "Offline marketplace payout reconciliation for IDR ledgers"
  homepage "https://github.com/wauprianto/PayoutTrace"
  url "https://github.com/wauprianto/PayoutTrace/releases/download/v0.2.0-alpha.1/payouttrace-0.2.0-alpha.1.tgz"
  version "0.2.0-alpha.1"
  sha256 "ae19e21cece80ba582507fd0a4d5df7ca808233c410911680ad5772061796ab0"
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args, "."
    bin.install_symlink Dir["#{libexec}/bin/*"]
  end

  test do
    system bin/"payouttrace", "demo", "--out", testpath/"demo-artifacts"
    summary = (testpath/"demo-artifacts/summary.json").read
    assert_match '"orders": 12450', summary
    assert_match '"unexplained": 3750000', summary
  end
end
