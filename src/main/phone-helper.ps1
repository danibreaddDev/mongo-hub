# Reads phones connected by USB. Windows gives them no drive letter, so this uses the same
# shell API as File Explorer. One JSON request per input line, one JSON answer per output line.
# Keep this file ASCII: Windows PowerShell 5.1 misreads UTF-8 files without BOM.
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing, System.Web.Extensions -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

[StructLayout(LayoutKind.Sequential, Pack = 4)]
public struct PropertyKey {
  public Guid Format; public uint Id;
  public PropertyKey(string format, uint id) { Format = new Guid(format); Id = id; }
}
[StructLayout(LayoutKind.Sequential)]
public struct NativeSize { public int Width; public int Height; }

[ComImport, Guid("7e9fb0d3-919f-4307-ab2e-9b1860310c93"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItem2 {
  void BindToHandler(IntPtr context, ref Guid handler, ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object result);
  void GetParent(out IntPtr parent);
  void GetDisplayName(uint form, [MarshalAs(UnmanagedType.LPWStr)] out string name);
  void GetAttributes(uint mask, out uint attributes);
  void Compare(IntPtr other, uint hint, out int order);
  void GetPropertyStore(int flags, ref Guid iid, out IntPtr store);
  void GetPropertyStoreWithCreateObject(int flags, IntPtr create, ref Guid iid, out IntPtr store);
  void GetPropertyStoreForKeys(IntPtr keys, uint count, int flags, ref Guid iid, out IntPtr store);
  void GetPropertyDescriptionList(IntPtr key, ref Guid iid, out IntPtr list);
  void Update(IntPtr context);
  void GetProperty(ref PropertyKey key, IntPtr value);
  void GetCLSID(ref PropertyKey key, out Guid value);
  [PreserveSig] int GetFileTime(ref PropertyKey key, out long value);
  [PreserveSig] int GetInt32(ref PropertyKey key, out int value);
  [PreserveSig] int GetString(ref PropertyKey key, [MarshalAs(UnmanagedType.LPWStr)] out string value);
  [PreserveSig] int GetUInt32(ref PropertyKey key, out uint value);
  [PreserveSig] int GetUInt64(ref PropertyKey key, out ulong value);
}
[ComImport, Guid("70629033-e363-4a28-a567-0db78006e6d7"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IEnumShellItems {
  [PreserveSig] int Next(uint count, [MarshalAs(UnmanagedType.IUnknown)] out object item, out uint fetched);
}
[ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IShellItemImageFactory {
  void GetImage(NativeSize size, int flags, out IntPtr bitmap);
}
[ComImport, Guid("947aab5f-0a5c-4c13-b4d6-4bf7836fc9f8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IFileOperation {
  void Advise(IntPtr sink, out uint cookie);
  void Unadvise(uint cookie);
  void SetOperationFlags(uint flags);
  void SetProgressMessage([MarshalAs(UnmanagedType.LPWStr)] string message);
  void SetProgressDialog(IntPtr dialog);
  void SetProperties(IntPtr properties);
  void SetOwnerWindow(IntPtr window);
  void ApplyPropertiesToItem(IntPtr item);
  void ApplyPropertiesToItems(IntPtr items);
  void RenameItem(IntPtr item, [MarshalAs(UnmanagedType.LPWStr)] string name, IntPtr sink);
  void RenameItems(IntPtr items, [MarshalAs(UnmanagedType.LPWStr)] string name);
  void MoveItem(IntPtr item, IntPtr folder, [MarshalAs(UnmanagedType.LPWStr)] string name, IntPtr sink);
  void MoveItems(IntPtr items, IntPtr folder);
  void CopyItem([MarshalAs(UnmanagedType.Interface)] IShellItem2 item, [MarshalAs(UnmanagedType.Interface)] IShellItem2 folder, [MarshalAs(UnmanagedType.LPWStr)] string name, IntPtr sink);
  void CopyItems(IntPtr items, IntPtr folder);
  void DeleteItem(IntPtr item, IntPtr sink);
  void DeleteItems(IntPtr items);
  void NewItem(IntPtr folder, uint attributes, [MarshalAs(UnmanagedType.LPWStr)] string name, [MarshalAs(UnmanagedType.LPWStr)] string template, IntPtr sink);
  void PerformOperations();
  void GetAnyOperationsAborted([MarshalAs(UnmanagedType.Bool)] out bool aborted);
}

// Windows Portable Devices: only what is needed to send one MTP command.
[StructLayout(LayoutKind.Explicit, Size = 24)]
public struct PropVariant { [FieldOffset(0)] public ushort Type; [FieldOffset(8)] public uint Number; }
[ComImport, Guid("625e2df8-6392-4cf0-9ad1-3cfa5f17775c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPortableDevice {
  void Open([MarshalAs(UnmanagedType.LPWStr)] string id, IDeviceValues client);
  void SendCommand(uint flags, IDeviceValues parameters, out IDeviceValues results);
  void Content(out IntPtr content);
  void Capabilities(out IntPtr capabilities);
  void Cancel();
  void Close();
}
[ComImport, Guid("6848f6f2-3155-4f86-b6f5-263eeeab3143"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IDeviceValues {
  void GetCount(out uint count);
  void GetAt(uint index, IntPtr key, IntPtr value);
  void SetValue(ref PropertyKey key, IntPtr value);
  void GetValue(ref PropertyKey key, IntPtr value);
  void SetString(ref PropertyKey key, [MarshalAs(UnmanagedType.LPWStr)] string value);
  void GetString(ref PropertyKey key, [MarshalAs(UnmanagedType.LPWStr)] out string value);
  void SetUInt(ref PropertyKey key, uint value);
  void GetUInt(ref PropertyKey key, out uint value);
  void SetInt(ref PropertyKey key, int value);
  void GetInt(ref PropertyKey key, out int value);
  void SetULong(ref PropertyKey key, ulong value);
  void GetULong(ref PropertyKey key, out ulong value);
  void SetLong(ref PropertyKey key, long value);
  void GetLong(ref PropertyKey key, out long value);
  void SetFloat(ref PropertyKey key, float value);
  void GetFloat(ref PropertyKey key, out float value);
  void SetError(ref PropertyKey key, int value);
  void GetError(ref PropertyKey key, out int value);
  void SetKey(ref PropertyKey key, ref PropertyKey value);
  void GetKey(ref PropertyKey key, out PropertyKey value);
  void SetBool(ref PropertyKey key, int value);
  void GetBool(ref PropertyKey key, out int value);
  void SetUnknown(ref PropertyKey key, IntPtr value);
  void GetUnknown(ref PropertyKey key, out IntPtr value);
  void SetGuid(ref PropertyKey key, ref Guid value);
  void GetGuid(ref PropertyKey key, out Guid value);
  void SetBuffer(ref PropertyKey key, [MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 2)] byte[] value, uint length);
  void GetBuffer(ref PropertyKey key, out IntPtr value, out uint length);
  void SetValues(ref PropertyKey key, IDeviceValues value);
  void GetValues(ref PropertyKey key, out IDeviceValues value);
  void SetList(ref PropertyKey key, IDeviceList value);
}
[ComImport, Guid("89b2e422-4f1b-4316-bcef-a44afea83eb3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IDeviceList {
  void GetCount(out uint count);
  void GetAt(uint index, IntPtr value);
  void Add(ref PropVariant value);
}

// Reads any piece of a file with Android's GetPartialObject64. The shell stream cannot jump: it
// reads everything before the requested position again each time the file is opened.
public static class PartialReader {
  const uint GetPartialObject64 = 0x95C1, Ok = 0x2001;
  static Guid Mtp = new Guid("4d545058-1a2e-4106-a357-771e0819fc56");
  static IPortableDevice device; static string deviceId;
  static PropertyKey MtpKey(uint id) { return new PropertyKey("4d545058-1a2e-4106-a357-771e0819fc56", id); }
  static object Create(string clsid) { return Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid(clsid))); }
  static IDeviceValues NewValues() { return (IDeviceValues)Create("0c15d503-d017-47ce-9016-7b3f978721cc"); }

  public static void Close() {
    if (device == null) return;
    try { device.Close(); } catch { }
    Marshal.FinalReleaseComObject(device);
    device = null; deviceId = null;
  }
  static void Connect(string id) {
    if (deviceId == id) return;
    Close();
    IDeviceValues client = NewValues();
    PropertyKey access = new PropertyKey("204D9F0C-2292-4080-9F42-40664E70F859", 9);
    // Windows only accepts MTP commands with write access. The only one sent here reads.
    client.SetUInt(ref access, 0xC0000000);
    IPortableDevice opened = (IPortableDevice)Create("728a21c5-3d9e-48d7-9810-864848f0f404");
    opened.Open(id, client);
    device = opened; deviceId = id;
  }
  static IDeviceValues Command(uint id) {
    IDeviceValues values = NewValues();
    PropertyKey category = new PropertyKey("F0422A9C-5DC8-4440-B5BD-5DF28835658A", 1001);
    PropertyKey command = new PropertyKey("F0422A9C-5DC8-4440-B5BD-5DF28835658A", 1002);
    values.SetGuid(ref category, ref Mtp);
    values.SetUInt(ref command, id);
    return values;
  }
  static IDeviceValues Send(IDeviceValues command) {
    IDeviceValues results;
    device.SendCommand(0, command, out results);
    PropertyKey error = new PropertyKey("F0422A9C-5DC8-4440-B5BD-5DF28835658A", 1003);
    int code; results.GetError(ref error, out code);
    Marshal.ThrowExceptionForHR(code);
    return results;
  }
  public static byte[] Read(string id, uint handle, long start, int length) {
    Connect(id);
    IDeviceList arguments = (IDeviceList)Create("08a99e2f-6d6d-4b80-af5a-baf2bcbe4cb9");
    foreach (uint number in new uint[] { handle, (uint)start, (uint)(start >> 32), (uint)length }) {
      PropVariant value = new PropVariant(); value.Type = 19; value.Number = number;
      arguments.Add(ref value);
    }
    PropertyKey operation = MtpKey(1001), parameters = MtpKey(1002), response = MtpKey(1003), context = MtpKey(1006),
      total = MtpKey(1007), toRead = MtpKey(1008), wasRead = MtpKey(1009), data = MtpKey(1012);
    IDeviceValues begin = Command(13);
    begin.SetUInt(ref operation, GetPartialObject64);
    begin.SetList(ref parameters, arguments);
    IDeviceValues begun = Send(begin);
    string transfer; begun.GetString(ref context, out transfer);
    uint size; begun.GetUInt(ref total, out size);
    MemoryStream bytes = new MemoryStream();
    try {
      while (bytes.Length < size) {
        uint piece = Math.Min(size - (uint)bytes.Length, 1u << 18);
        IDeviceValues read = Command(15);
        read.SetString(ref context, transfer);
        read.SetUInt(ref toRead, piece);
        read.SetBuffer(ref data, new byte[piece], piece);
        IDeviceValues answer = Send(read);
        uint count; answer.GetUInt(ref wasRead, out count);
        if (count == 0) break;
        IntPtr pointer; uint pointerSize; answer.GetBuffer(ref data, out pointer, out pointerSize);
        byte[] chunk = new byte[count];
        Marshal.Copy(pointer, chunk, 0, (int)count);
        Marshal.FreeCoTaskMem(pointer);
        bytes.Write(chunk, 0, chunk.Length);
      }
    } finally {
      IDeviceValues end = Command(17);
      end.SetString(ref context, transfer);
      uint code; Send(end).GetUInt(ref response, out code);
      if (code != Ok) throw new IOException("MTP 0x" + code.ToString("X"));
    }
    return bytes.ToArray();
  }
}

public static class PhoneHelper {
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr context, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IShellItem2 item);
  [DllImport("gdi32.dll")]
  static extern bool DeleteObject(IntPtr handle);

  const string ThisPc = "::{20D04FE0-3AEA-1069-A2D8-08002B30309D}";
  const string Wpd = "EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C";
  const uint Folder = 0x20000000, FileSystem = 0x40000000;
  static readonly PropertyKey FileName = new PropertyKey("41CF5AE0-F75A-4806-BD87-59C7D9248EB9", 100);
  static readonly PropertyKey PhoneFileName = new PropertyKey(Wpd, 12);
  static readonly PropertyKey FileSize = new PropertyKey("B725F130-47EF-101A-A5F1-02608C9EEBAC", 12);
  static readonly PropertyKey Modified = new PropertyKey("B725F130-47EF-101A-A5F1-02608C9EEBAC", 14);
  // Listed items stay open: finding one again by its path means walking the phone.
  static readonly Dictionary<string, IShellItem2> known = new Dictionary<string, IShellItem2>();

  static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
  static readonly StreamWriter output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
  static void Send(string key, object value) { output.WriteLine(json.Serialize(new Dictionary<string, object> { { key, value } })); }

  static IShellItem2 Open(string path) {
    IShellItem2 item;
    if (known.TryGetValue(path, out item)) return item;
    Guid iid = typeof(IShellItem2).GUID;
    SHCreateItemFromParsingName(path, IntPtr.Zero, ref iid, out item);
    return item;
  }
  static IEnumerable<IShellItem2> Children(IShellItem2 folder) {
    Guid handler = new Guid("94F60519-2850-4924-AA5A-D15E84868039");
    Guid iid = typeof(IEnumShellItems).GUID;
    object result;
    folder.BindToHandler(IntPtr.Zero, ref handler, ref iid, out result);
    IEnumShellItems list = (IEnumShellItems)result;
    object item; uint fetched;
    while (list.Next(1, out item, out fetched) == 0 && fetched == 1) yield return (IShellItem2)item;
  }
  static bool Has(IShellItem2 item, uint attribute) {
    uint attributes; item.GetAttributes(attribute, out attributes);
    return (attributes & attribute) != 0;
  }
  static string PathOf(IShellItem2 item) { string path; item.GetDisplayName(0x80028000, out path); return path; }
  static string Label(IShellItem2 item) { string name; item.GetDisplayName(0, out name); return name; }
  // The label can hide the extension, depending on the Explorer settings.
  static string NameOf(IShellItem2 item) {
    foreach (PropertyKey option in new[] { FileName, PhoneFileName }) {
      PropertyKey key = option; string name;
      if (item.GetString(ref key, out name) == 0 && !string.IsNullOrEmpty(Path.GetExtension(name))) return name;
    }
    return Label(item);
  }
  static Dictionary<string, object> Entry(IShellItem2 item, string name) {
    string path = PathOf(item);
    known[path] = item;
    return new Dictionary<string, object> { { "path", path }, { "name", name } };
  }

  static object Devices() {
    var found = new List<object>();
    foreach (IShellItem2 item in Children(Open(ThisPc)))
      if (Has(item, Folder) && !Has(item, FileSystem) && PathOf(item).Contains("\\\\?\\")) found.Add(Entry(item, Label(item)));
    return found;
  }
  // Photo folders of every storage: DCIM and Pictures with their subfolders. Some iPhones have
  // no DCIM and put month folders such as 202607_a directly in the storage.
  static object Folders(string device) {
    var found = new List<object>();
    foreach (IShellItem2 storage in Children(Open(device))) {
      if (!Has(storage, Folder)) continue;
      foreach (IShellItem2 folder in Children(storage)) {
        if (!Has(folder, Folder)) continue;
        string name = Label(folder);
        bool month = System.Text.RegularExpressions.Regex.IsMatch(name, "^(20\\d{4}|\\d{3}APPLE)");
        bool photos = name.Equals("DCIM", StringComparison.OrdinalIgnoreCase) || name.Equals("Pictures", StringComparison.OrdinalIgnoreCase);
        if (!month && !photos) continue;
        found.Add(Entry(folder, name));
        if (!photos) continue;
        foreach (IShellItem2 child in Children(folder)) {
          string label = Label(child);
          if (Has(child, Folder) && !label.StartsWith(".")) found.Add(Entry(child, name + " / " + label));
        }
      }
    }
    return found;
  }
  static object Files(string folder) {
    var found = new List<object>();
    foreach (IShellItem2 item in Children(Open(folder))) {
      if (Has(item, Folder)) continue;
      var entry = Entry(item, NameOf(item));
      PropertyKey key = FileSize; ulong size;
      entry["size"] = item.GetUInt64(ref key, out size) == 0 ? (object)size : null;
      key = Modified; long time;
      entry["date"] = item.GetFileTime(ref key, out time) == 0 && time > 0
        ? DateTime.FromFileTime(time).ToString("yyyy-MM-ddTHH:mm:ss") : null;
      found.Add(entry);
      // The first read after plugging the phone in is slow: about 17 ms per file.
      if (found.Count % 25 == 0) Send("progress", found.Count);
    }
    return found;
  }
  static object Thumbnail(string path, int side) {
    IntPtr handle;
    // 8: only a real thumbnail, never the generic icon.
    ((IShellItemImageFactory)Open(path)).GetImage(new NativeSize { Width = side, Height = side }, 8, out handle);
    try {
      using (Bitmap image = Image.FromHbitmap(handle))
      using (var output = new MemoryStream()) {
        image.Save(output, ImageFormat.Jpeg);
        return Convert.ToBase64String(output.ToArray());
      }
    } finally { DeleteObject(handle); }
  }
  // The last file read stays open while its next pieces are requested.
  static System.Runtime.InteropServices.ComTypes.IStream reading;
  static string readingPath;
  static void StopReading() {
    if (reading != null) Marshal.FinalReleaseComObject(reading);
    reading = null; readingPath = null;
  }
  static bool noPieces;
  static object Read(string path, long start, int length) {
    int device = path.IndexOf(@"\\?\");
    if (device >= 0 && !noPieces) {
      PropertyKey key = new PropertyKey("EF6B490D-5CD8-437A-AFFC-DA8B60EE4A3C", 2); string id;
      if (Open(path).GetString(ref key, out id) == 0 && id.StartsWith("o")) {
        string deviceId = path.Substring(device, path.IndexOf('}', device) + 1 - device);
        try {
          return Convert.ToBase64String(PartialReader.Read(deviceId, Convert.ToUInt32(id.Substring(1), 16), start, length));
        } catch (Exception) {
          // Not an Android phone, or it was unplugged: the shell stream tells which.
          PartialReader.Close(); noPieces = true;
        }
      }
    }
    return ReadStream(path, start, length);
  }
  static object ReadStream(string path, long start, int length) {
    if (readingPath != path) {
      StopReading();
      Guid handler = new Guid("1CEBB3AB-7C10-499a-A417-92CA16C4CB83");
      Guid iid = new Guid("0000000c-0000-0000-C000-000000000046");
      object stream;
      Open(path).BindToHandler(IntPtr.Zero, ref handler, ref iid, out stream);
      reading = (System.Runtime.InteropServices.ComTypes.IStream)stream;
      readingPath = path;
    }
    IntPtr count = Marshal.AllocCoTaskMem(8);
    try {
      reading.Seek(start, 0, count);
      if (Marshal.ReadInt64(count) != start) throw new IOException("Cannot seek");
      byte[] buffer = new byte[length];
      reading.Read(buffer, length, count);
      return Convert.ToBase64String(buffer, 0, Marshal.ReadInt32(count));
    } catch { StopReading(); throw; }
    finally { Marshal.FreeCoTaskMem(count); }
  }
  static object Copy(string path, string folder, string name) {
    var operation = (IFileOperation)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("3ad05575-8857-4850-9277-11b85bdb8e09")));
    try {
      // No windows, no questions, and stop at the first error.
      operation.SetOperationFlags(0x4 | 0x10 | 0x200 | 0x400 | 0x100000);
      operation.CopyItem(Open(path), Open(folder), name, IntPtr.Zero);
      operation.PerformOperations();
      bool aborted; operation.GetAnyOperationsAborted(out aborted);
      if (aborted) throw new IOException("Copy aborted");
      return true;
    } finally { Marshal.ReleaseComObject(operation); }
  }

  static object Handle(Dictionary<string, object> request) {
    Func<string, string> text = key => (string)request[key];
    if (text("action") != "read") StopReading();
    // The picker lists the folders when it opens: the phone may be another one.
    if (text("action") == "folders") noPieces = false;
    switch (text("action")) {
      case "devices": return Devices();
      case "folders": return Folders(text("path"));
      case "files": return Files(text("path"));
      case "thumbnail": return Thumbnail(text("path"), (int)request["side"]);
      case "read": return Read(text("path"), Convert.ToInt64(request["start"]), (int)request["length"]);
      case "copy": return Copy(text("path"), text("folder"), text("name"));
      default: throw new ArgumentException("Unknown action");
    }
  }
  public static void Run() {
    var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
    string line;
    while ((line = input.ReadLine()) != null) {
      var request = json.Deserialize<Dictionary<string, object>>(line);
      object result;
      try { result = Handle(request); } catch (Exception error) { Send("error", error.Message); continue; }
      Send("result", result);
    }
  }
}
'@
[PhoneHelper]::Run()
