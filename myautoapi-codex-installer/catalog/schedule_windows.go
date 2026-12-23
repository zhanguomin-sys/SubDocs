package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/xml"
	"errors"
	"fmt"
	"os/exec"
	"runtime"
	"strings"
	"syscall"
	"time"

	"github.com/go-ole/go-ole"
	"github.com/go-ole/go-ole/oleutil"
)

func quiet(cmd *exec.Cmd) { cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} }

func taskDefinition(home, exe, sid string) string {
	escape := func(s string) string {
		var b bytes.Buffer
		xml.EscapeText(&b, []byte(s))
		return b.String()
	}
	start := time.Now().Add(15 * time.Minute).Format("2006-01-02T15:04:05")
	return fmt.Sprintf(`<?xml version="1.0"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo><Description>Refresh the local Codex model list for MyAutoAPI every 15 minutes</Description></RegistrationInfo>
  <Triggers><TimeTrigger>
    <Repetition><Interval>PT15M</Interval></Repetition>
    <StartBoundary>%s</StartBoundary><Enabled>true</Enabled>
  </TimeTrigger></Triggers>
  <Principals><Principal id="CurrentUser">
    <UserId>%s</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel>
  </Principal></Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <StartWhenAvailable>true</StartWhenAvailable>
    <ExecutionTimeLimit>PT2M</ExecutionTimeLimit>
  </Settings>
  <Actions Context="CurrentUser"><Exec>
    <Command>%s</Command><Arguments>--action refresh --home "%s"</Arguments>
  </Exec></Actions>
</Task>`, start, sid, escape(exe), escape(home))
}

// Use the current interactive user only. Call the local Task Scheduler
// directly so setup does not require a PowerShell module or a password.
func task(ctx context.Context, home, exe string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	token, err := syscall.OpenCurrentProcessToken()
	if err != nil {
		return err
	}
	defer token.Close()
	user, err := token.GetTokenUser()
	if err != nil {
		return err
	}
	sid, err := user.User.Sid.String()
	if err != nil {
		return err
	}
	hash := sha256.Sum256([]byte(strings.ToLower(home)))
	name := fmt.Sprintf("MyAutoAPI-Codex-Models-%x-%s", hash[:6], sid)
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if err = ole.CoInitializeEx(0, ole.COINIT_MULTITHREADED); err != nil {
		return err
	}
	defer ole.CoUninitialize()
	obj, err := oleutil.CreateObject("Schedule.Service")
	if err != nil {
		return err
	}
	defer obj.Release()
	service, err := obj.QueryInterface(ole.IID_IDispatch)
	if err != nil {
		return err
	}
	defer service.Release()
	if _, err = oleutil.CallMethod(service, "Connect"); err != nil {
		return err
	}
	root, err := oleutil.CallMethod(service, "GetFolder", "\\")
	if err != nil {
		return err
	}
	defer root.Clear()
	folder := root.ToIDispatch()
	if folder == nil {
		return errCatalog
	}
	if exe == "" {
		_, err = oleutil.CallMethod(folder, "DeleteTask", name, 0)
		var comErr *ole.OleError
		// IDispatch may wrap ERROR_FILE_NOT_FOUND in a COM exception.
		if errors.As(err, &comErr) && (uint32(comErr.Code()) == 0x80070002 ||
			(uint32(comErr.Code()) == 0x80020009 && strings.HasSuffix(fmt.Sprint(comErr.SubError()), "0x80070002"))) {
			return nil
		}
		return err
	}
	const createOrUpdate = 6
	const interactiveToken = 3
	// Interactive logon requires a null password (VT_NULL). An empty
	// BSTR is a supplied password and causes ERROR_LOGON_FAILURE.
	registered, err := oleutil.CallMethod(folder, "RegisterTask", name, taskDefinition(home, exe, sid), createOrUpdate, sid, nil, interactiveToken)
	if err != nil {
		return err
	}
	defer registered.Clear()
	return nil
}
func schedule(ctx context.Context, home, exe string) error { return task(ctx, home, exe) }
func unschedule(ctx context.Context, home string) error    { return task(ctx, home, "") }
