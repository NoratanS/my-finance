// A temporary <a download> on an object URL: the only way to save a file the page built.
export function saveFile(name: string, file: Blob) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Revoked well after the click: an early revoke has cut downloads short in Safari (FileSaver.js waits 40 s).
  setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 40_000)
}
