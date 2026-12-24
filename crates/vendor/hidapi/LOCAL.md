# WebHID's hidapi source

Base: [hidapi 2.6.6 on crates.io](https://crates.io/crates/hidapi/2.6.6).
The workspace uses this copy on Linux, Windows, and macOS, including for native
CI and cross-compilation. The upstream license files are preserved.

- The Linux native backend retains WebHID's UHID enumeration fixes.
- The report API splits an open device into an input half and an output/feature
  half. Only those two roles can share the device. A general-purpose
  HidDevice is still not Sync. Both halves must be dropped before the device
  closes.
- Windows gives input, output, and feature operations separate OVERLAPPED
  state. A timed-out input read can remain pending. Closing or cancelling a
  pending operation drains it before freeing its storage.
- macOS reads from the native callback queue. The input reader's error string
  is separate from the output/feature worker's error string, and disconnect
  and shutdown flags are atomic. The original callback queue still uses its
  internal mutex and condition variable.
