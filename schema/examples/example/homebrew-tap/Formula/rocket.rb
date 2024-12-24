# A formula of example/homebrew-tap.
class Rocket < Formula
  desc "Launches local services from the command line"
  homepage "https://rocket.acme.example/"
  url "https://github.com/acme/rocket/releases/download/v1.2.0/rocket_1.2.0_darwin_arm64.tar.gz"
  version "1.2.0"
  sha256 "96c05e261c26601e6c833eb3d5c0e387058b42c8475b4764c2d969680331fb6a"
  license "MIT"

  def install
    bin.install "rocket"
  end

  service do
    run [opt_bin/"rocket", "serve"]
  end

  test do
    system bin/"rocket", "version"
  end
end
