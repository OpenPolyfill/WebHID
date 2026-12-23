use std::sync::Arc;

use crate::{HidDevice, HidResult};

struct ReportDevice {
    handle: HidDevice,
}

// SAFETY: A consumed HidDevice is only reachable through its two non-Clone
// halves. Each half requires exclusive access; neither exposes its inner
// device or can call the other half's methods. Windows uses separate async
// states for reads and writes/features. macOS uses separate read diagnostics
// and protects the input queue independently of output calls. Linux uses
// independent syscalls on one fd. The last Arc closes the handle.
unsafe impl Sync for ReportDevice {}

/// Exclusive input-report receiver for a split HID device.
pub struct HidReportReader(Arc<ReportDevice>);

/// Exclusive output/feature-report endpoint for a split HID device.
pub struct HidReportWriter(Arc<ReportDevice>);

impl HidDevice {
    /// Split an open device into one reader and one output/feature writer.
    /// Both operate independently on the same OS handle.
    pub fn into_report_halves(self) -> (HidReportReader, HidReportWriter) {
        let shared = Arc::new(ReportDevice { handle: self });
        (
            HidReportReader(Arc::clone(&shared)),
            HidReportWriter(shared),
        )
    }
}

impl HidReportReader {
    /// Read an input report, returning zero on timeout.
    pub fn read_timeout(&mut self, buf: &mut [u8], timeout_ms: i32) -> HidResult<usize> {
        self.0.handle.read_timeout(buf, timeout_ms)
    }
}

impl HidReportWriter {
    /// Send an output report including its report ID.
    pub fn write(&mut self, data: &[u8]) -> HidResult<usize> {
        self.0.handle.write(data)
    }

    /// Send a feature report including its report ID.
    pub fn send_feature_report(&mut self, data: &[u8]) -> HidResult<()> {
        self.0.handle.send_feature_report(data)
    }

    /// Receive the feature report selected by the first byte of the buffer.
    pub fn get_feature_report(&mut self, buf: &mut [u8]) -> HidResult<usize> {
        self.0.handle.get_feature_report(buf)
    }
}
