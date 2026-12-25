require "rails_helper"

RSpec.describe ImportFile do
  def input(filename, bytes)
    described_class.new(filename, Base64.strict_encode64(bytes)).input
  end

  it "sends images inline at high detail" do
    { "jpg" => "\xff\xd8\xff\xe0", "png" => "\x89PNG\r\n\x1a\n", "webp" => "RIFF1234WEBPVP8 " }.each do |ext, bytes|
      mime = ext == "jpg" ? "jpeg" : ext
      expect(input("me.#{ext}", bytes)).to eq(type: "input_image", detail: "high",
        image_url: "data:image/#{mime};base64,#{Base64.strict_encode64(bytes)}")
    end
  end

  it "sends PDF, Polish and English CSV with generic filenames" do
    [ [ "pdf", "%PDF-1.6\n%%EOF" ], [ "csv", "Spółka;Wartość\nABC;1,20" ], [ "csv", "a,b\n1,2" ] ].each do |ext, bytes|
      expect(input("private.#{ext}", bytes)).to include(type: "input_file", filename: "statement.#{ext}",
        file_data: end_with(";base64,#{Base64.strict_encode64(bytes)}"))
    end
  end

  it "recognizes an XLSX workbook inside a ZIP" do
    expect(input("private.xlsx", workbook)).to include(type: "input_file", filename: "statement.xlsx",
      file_data: start_with("data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,"))
  end

  it "rejects disguised, encrypted, oversized and malformed inputs" do
    [ [ "xls", "PK\x03\x04" ], [ "xlsx", "PK\x03\x04xl/workbook.xml" ], [ "xlsx", workbook(50.megabytes) ],
      [ "pdf", "%PDF-1.6 /Encrypt" ], [ "csv", "foo\0,abc\n123,456" ], [ "csv", "not a table" ],
      [ "png", "bogus" ], [ "png", "\x89PNG\r\n\x1a\n" + "x" * 3.megabytes ] ].each do |ext, bytes|
      expect { input("me.#{ext}", bytes) }.to raise_error(ImportFile::Invalid)
    end
  end

  it "counts PDF pages inside compressed object streams", :aggregate_failures do
    expect(input("me.pdf", compressed_pdf("<</Type/Page/Parent 1 0 R>>" * 10))).to include(type: "input_file")
    expect { input("me.pdf", compressed_pdf("<</Type /Page>>" * 6, "<</Type/Page>>" * 5)) }.to raise_error(ImportFile::Invalid)
  end

  it "refuses a PDF whose object streams are broken or expand too far" do
    broken = "%PDF-1.7\n1 0 obj<</Type/ObjStm>>stream\nnot zlib\nendstream"
    [ broken, compressed_pdf("0" * 21.megabytes) ].each do |bytes|
      expect { input("me.pdf", bytes) }.to raise_error(ImportFile::Invalid)
    end
  end

  def compressed_pdf(*objects)
    streams = objects.map { "1 0 obj\n<</Filter/FlateDecode/Type/ObjStm/N 1>>\nstream\r\n".b + Zlib.deflate(it) + "\nendstream\nendobj\n" }
    "%PDF-1.7\n".b + streams.join
  end

  it "refuses non-base64" do
    expect { described_class.new("me.csv", "!!!") }.to raise_error(ImportFile::Invalid)
  end

  def directory_entry(fields, offset, name)
    "PK\1\2" + [ 20 ].pack("v") + fields + "\0" * 10 + [ offset ].pack("V") + name
  end

  # Empty entries suffice to exercise the ZIP directory without a compressor.
  def workbook(size = 0)
    data = +""
    directory = +""
    %w[[Content_Types].xml xl/workbook.xml xl/worksheets/sheet1.xml].each do |name|
      fields = [ 20, 0, 0, 0, 0, 0, 0, size, name.size, 0 ].pack("v5V3v2")
      directory << directory_entry(fields, data.size, name)
      data << "PK\3\4" << fields << name
    end
    [ data, directory, "PK\5\6", [ 0, 0, 3, 3, directory.size, data.size, 0 ].pack("v4V2v") ].join
  end
end
