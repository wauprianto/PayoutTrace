//go:build windows

// PayoutTrace portable offline viewer. No network client and no installer.
package main

import (
	_ "embed"
	"fmt"
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

// These files are generated into an isolated build directory by build-launcher.py.
//
//go:embed PayoutTrace.html
var html []byte

//go:embed LICENSE
var projectLicense []byte

//go:embed GO-LICENSE.txt
var goLicense []byte

var version = "development"

func fail(err error) {
	fmt.Fprintln(os.Stderr, "PayoutTrace:", err)
	os.Exit(1)
}

func writeExclusive(path string) error {
	f, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		return err
	}
	_, writeErr := f.Write(html)
	closeErr := f.Close()
	if writeErr != nil {
		_ = os.Remove(path)
		return writeErr
	}
	if closeErr != nil {
		_ = os.Remove(path)
		return closeErr
	}
	return nil
}

// ShellExecuteW opens the exact local HTML file with the associated default browser,
// without passing paths through cmd.exe or PowerShell.
func openLocalFile(path string) error {
	verb, err := syscall.UTF16PtrFromString("open")
	if err != nil {
		return err
	}
	file, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	proc := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	result, _, _ := proc.Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(file)), 0, 0, 1)
	if result <= 32 {
		return fmt.Errorf("could not open browser (shell error %d); open %s manually", result, path)
	}
	return nil
}

func main() {
	args := os.Args[1:]
	switch {
	case len(args) == 1 && (args[0] == "--help" || args[0] == "-h"):
		fmt.Println("PayoutTrace offline viewer " + version + "\nRun without arguments to open the app.\n--extract NEW_FILE  Write the embedded HTML without overwriting.\n--version           Show the release version.\n--license           Show included licenses.")
	case len(args) == 1 && args[0] == "--version":
		fmt.Println(version)
	case len(args) == 1 && args[0] == "--license":
		fmt.Printf("%s\n\nGo runtime:\n%s\n", projectLicense, goLicense)
	case len(args) == 2 && args[0] == "--extract":
		if err := writeExclusive(args[1]); err != nil {
			fail(err)
		}
	case len(args) == 0:
		// A fresh temp directory avoids launching a pre-existing, tampered HTML file.
		// It contains only static program bytes, never the user's input data.
		dir, err := os.MkdirTemp("", "PayoutTrace-")
		if err != nil {
			fail(err)
		}
		path := filepath.Join(dir, "PayoutTrace.html")
		if err := writeExclusive(path); err != nil {
			fail(err)
		}
		if err := openLocalFile(path); err != nil {
			fail(err)
		}
	default:
		fail(fmt.Errorf("unknown arguments; use --help"))
	}
}
