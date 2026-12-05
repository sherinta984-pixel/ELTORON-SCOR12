' Last 3 Minutes — Raid Effects Console trigger
' Kabaddi Scoreboard Overlay · vMix shortcut
' The app and Overlay Service must be running on this same PC.
' Effect duration is read from the Raid Effects Console settings.

Try
    Using vmixClient As New System.Net.WebClient()
        vmixClient.Headers(System.Net.HttpRequestHeader.ContentType) = "application/json"
        Dim payload As String = "{""type"":""last_3_min""}"
        Dim response As String = vmixClient.UploadString("http://127.0.0.1:3210/api/raid/trigger", "POST", payload)
        Console.WriteLine("Last 3 Minutes: " & response)
    End Using
Catch ex As Exception
    Console.WriteLine("Last 3 Minutes failed: " & ex.Message)
End Try
